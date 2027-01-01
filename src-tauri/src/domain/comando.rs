//! Transforma um perfil no comando exato que será executado.

use std::path::{Path, PathBuf};

use super::perfil::{OrigemPerfil, Perfil};
use super::prompt;
use super::servidor_ssh::ServidorSsh;

/// Programa, argumentos e ambiente prontos para execução. Cada argumento é separado: nada passa
/// por um shell intermediário, então não há o que injetar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ComandoShell {
    pub programa: PathBuf,
    pub argumentos: Vec<String>,
    pub ambiente: Vec<(String, String)>,
    pub pasta: PathBuf,
}

/// Dados da máquina usados na montagem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContextoShell {
    pub prompt_kali: bool,
    pub usuario: String,
    pub maquina: String,
    /// Pasta do usuário.
    pub pasta_inicial: PathBuf,
    /// Pasta em que a janela foi aberta, quando não é a do usuário.
    pub pasta_pedida: Option<PathBuf>,
    /// Valor atual de `WSLENV`, que precisa ser preservado.
    pub wslenv: Option<String>,
}

/// Monta o comando do perfil.
pub fn montar(perfil: &Perfil, contexto: &ContextoShell) -> ComandoShell {
    let (programa, argumentos, especifico) = match &perfil.origem {
        OrigemPerfil::PowerShell { programa } => {
            (programa, argumentos_powershell(contexto.prompt_kali), Vec::new())
        }
        OrigemPerfil::Cmd { programa } => (programa, Vec::new(), ambiente_cmd(contexto)),
        OrigemPerfil::Wsl { programa, distribuicao } => {
            let pasta = contexto.pasta_pedida.as_deref();
            (programa, argumentos_wsl(distribuicao, pasta), ambiente_wsl(contexto))
        }
        OrigemPerfil::ShellPosix { programa } if programa.ends_with("bash") => {
            (programa, Vec::new(), ambiente_bash(contexto))
        }
        OrigemPerfil::ShellPosix { programa } => (programa, Vec::new(), Vec::new()),
        OrigemPerfil::Ssh { programa, servidor } => {
            (programa, argumentos_ssh(servidor), Vec::new())
        }
    };
    let comum = [par("TERM", "xterm-256color"), par("COLORTERM", "truecolor")];
    ComandoShell {
        programa: programa.clone(),
        argumentos,
        ambiente: comum.into_iter().chain(especifico).collect(),
        pasta: contexto.pasta_pedida.as_ref().unwrap_or(&contexto.pasta_inicial).clone(),
    }
}

fn par(nome: &str, valor: &str) -> (String, String) {
    (nome.to_owned(), valor.to_owned())
}

fn textos(valores: &[&str]) -> Vec<String> {
    valores.iter().map(|valor| (*valor).to_owned()).collect()
}

fn argumentos_powershell(prompt_kali: bool) -> Vec<String> {
    if prompt_kali {
        textos(&["-NoLogo", "-NoExit", "-Command", prompt::POWERSHELL])
    } else {
        textos(&["-NoLogo"])
    }
}

/// O `wsl` aceita a pasta do Windows e a traduz para a do Linux.
fn argumentos_wsl(distribuicao: &str, pasta: Option<&Path>) -> Vec<String> {
    let pasta = pasta.map_or_else(|| "~".into(), Path::to_string_lossy);
    textos(&["--distribution", distribuicao, "--cd", &pasta])
}

fn argumentos_ssh(servidor: &ServidorSsh) -> Vec<String> {
    let mut argumentos = vec!["-p".to_owned(), servidor.porta.to_string()];
    if let Some(chave) = &servidor.chave {
        argumentos.extend(["-i".to_owned(), chave.clone()]);
    }
    // O `--` encerra as opções: o destino nunca é lido como uma delas.
    argumentos.extend(["--".to_owned(), servidor.destino()]);
    argumentos
}

fn ambiente_cmd(contexto: &ContextoShell) -> Vec<(String, String)> {
    if !contexto.prompt_kali {
        return Vec::new();
    }
    vec![par("PROMPT", &prompt::cmd(&contexto.usuario, &contexto.maquina))]
}

fn ambiente_bash(contexto: &ContextoShell) -> Vec<(String, String)> {
    if !contexto.prompt_kali {
        return Vec::new();
    }
    vec![par("PROMPT_COMMAND", prompt::BASH)]
}

/// O Linux do WSL só enxerga as variáveis do Windows listadas em `WSLENV`.
fn ambiente_wsl(contexto: &ContextoShell) -> Vec<(String, String)> {
    let mut compartilhadas: Vec<&str> = contexto.wslenv.iter().map(String::as_str).collect();
    compartilhadas.push("COLORTERM/u");
    let mut ambiente = ambiente_bash(contexto);
    if !ambiente.is_empty() {
        compartilhadas.push("PROMPT_COMMAND/u");
    }
    ambiente.push(par("WSLENV", &compartilhadas.join(":")));
    ambiente
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::domain::servidor_ssh::testes::servidor;

    fn contexto() -> ContextoShell {
        ContextoShell {
            prompt_kali: true,
            usuario: "ana".into(),
            maquina: "estacao".into(),
            pasta_inicial: PathBuf::from("/casa/ana"),
            pasta_pedida: None,
            wslenv: None,
        }
    }

    fn sem_prompt() -> ContextoShell {
        ContextoShell { prompt_kali: false, ..contexto() }
    }

    fn perfil(origem: OrigemPerfil) -> Perfil {
        Perfil { id: "p".into(), nome: "P".into(), origem }
    }

    fn valor<'a>(comando: &'a ComandoShell, nome: &str) -> Option<&'a str> {
        let par = comando.ambiente.iter().find(|(chave, _)| chave == nome);
        par.map(|(_, valor)| valor.as_str())
    }

    fn wsl() -> Perfil {
        perfil(OrigemPerfil::Wsl { programa: "wsl.exe".into(), distribuicao: "kali-linux".into() })
    }

    fn ssh(servidor: ServidorSsh) -> Perfil {
        Perfil::de_servidor(&servidor, "ssh".into())
    }

    #[test]
    fn todo_shell_abre_na_pasta_do_usuario_com_256_cores() {
        let posix = perfil(OrigemPerfil::ShellPosix { programa: "/bin/bash".into() });
        let comando = montar(&posix, &contexto());
        assert_eq!(comando.pasta, PathBuf::from("/casa/ana"));
        assert_eq!(valor(&comando, "TERM"), Some("xterm-256color"));
        assert_eq!(valor(&comando, "COLORTERM"), Some("truecolor"));
    }

    #[test]
    fn janela_aberta_em_uma_pasta_comeca_nela() {
        let contexto = ContextoShell { pasta_pedida: Some("C:\\projeto".into()), ..contexto() };
        let posix = perfil(OrigemPerfil::ShellPosix { programa: "/bin/bash".into() });
        assert_eq!(montar(&posix, &contexto).pasta, PathBuf::from("C:\\projeto"));
        let argumentos = montar(&wsl(), &contexto).argumentos;
        assert_eq!(argumentos, ["--distribution", "kali-linux", "--cd", "C:\\projeto"]);
    }

    #[test]
    fn powershell_recebe_o_prompt_sem_tocar_no_profile() {
        let origem = OrigemPerfil::PowerShell { programa: "powershell.exe".into() };
        let comando = montar(&perfil(origem.clone()), &contexto());
        assert_eq!(comando.argumentos, ["-NoLogo", "-NoExit", "-Command", prompt::POWERSHELL]);

        let puro = montar(&perfil(origem), &sem_prompt());
        assert_eq!(puro.argumentos, ["-NoLogo"]);
    }

    #[test]
    fn cmd_recebe_o_prompt_pela_variavel() {
        let origem = OrigemPerfil::Cmd { programa: "cmd.exe".into() };
        let comando = montar(&perfil(origem.clone()), &contexto());
        assert!(valor(&comando, "PROMPT").unwrap().contains("ana㉿estacao"));
        assert!(comando.argumentos.is_empty());
        assert_eq!(valor(&montar(&perfil(origem), &sem_prompt()), "PROMPT"), None);
    }

    #[test]
    fn wsl_abre_a_distribuicao_na_pasta_do_linux() {
        let comando = montar(&wsl(), &contexto());
        assert_eq!(comando.argumentos, ["--distribution", "kali-linux", "--cd", "~"]);
        assert_eq!(valor(&comando, "PROMPT_COMMAND"), Some(prompt::BASH));
        assert_eq!(valor(&comando, "WSLENV"), Some("COLORTERM/u:PROMPT_COMMAND/u"));
    }

    #[test]
    fn wsl_preserva_as_variaveis_que_o_usuario_ja_compartilhava() {
        let atual = ContextoShell { wslenv: Some("GOPATH/p".into()), ..sem_prompt() };
        let comando = montar(&wsl(), &atual);
        assert_eq!(valor(&comando, "WSLENV"), Some("GOPATH/p:COLORTERM/u"));
        assert_eq!(valor(&comando, "PROMPT_COMMAND"), None);
    }

    #[test]
    fn shell_posix_recebe_o_prompt_do_bash() {
        let origem = OrigemPerfil::ShellPosix { programa: "/bin/bash".into() };
        let comando = montar(&perfil(origem), &contexto());
        assert_eq!(valor(&comando, "PROMPT_COMMAND"), Some(prompt::BASH));
    }

    #[test]
    fn outro_shell_do_linux_fica_com_o_prompt_dele() {
        let origem = OrigemPerfil::ShellPosix { programa: "/usr/bin/zsh".into() };
        assert_eq!(valor(&montar(&perfil(origem), &contexto()), "PROMPT_COMMAND"), None);
    }

    #[test]
    fn ssh_separa_as_opcoes_do_destino() {
        let comando = montar(&ssh(servidor()), &contexto());
        assert_eq!(comando.argumentos, ["-p", "22", "--", "deploy@homologacao.exemplo.test"]);
        assert_eq!(valor(&comando, "PROMPT_COMMAND"), None);
    }

    #[test]
    fn ssh_usa_a_chave_quando_informada() {
        let com_chave =
            ServidorSsh { chave: Some("/casa/ana/.ssh/equipe".into()), porta: 2222, ..servidor() };
        let comando = montar(&ssh(com_chave), &contexto());
        assert_eq!(
            comando.argumentos,
            ["-p", "2222", "-i", "/casa/ana/.ssh/equipe", "--", "deploy@homologacao.exemplo.test"]
        );
    }
}
