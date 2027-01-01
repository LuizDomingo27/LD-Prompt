//! Sessões com o terminal e os shells de verdade desta máquina.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use ld_prompt_lib::domain::comando::{ComandoShell, ContextoShell, montar};
use ld_prompt_lib::domain::perfil::{OrigemPerfil, Perfil};
use ld_prompt_lib::infrastructure::shells::ShellsDoSistema;
use ld_prompt_lib::infrastructure::terminal_sistema::TerminalDoSistema;
use ld_prompt_lib::services::perfis::DetectorShells;
use ld_prompt_lib::services::sessoes::{GerenciadorSessoes, PedidoSessao};
use ld_prompt_lib::services::terminal::{SaidaSessao, Tamanho, TelaFechada};

const ESPERA_MAXIMA: Duration = Duration::from_secs(30);

/// Faz o papel do xterm.js: junta a saída e responde onde está o cursor, como o `ConPTY` exige.
struct TelaDeTeste {
    sessoes: Arc<GerenciadorSessoes>,
    id: OnceLock<u32>,
    texto: Mutex<String>,
    codigo: Mutex<Option<u32>>,
}

impl SaidaSessao for TelaDeTeste {
    fn dados(&self, bytes: &[u8]) -> Result<(), TelaFechada> {
        let trecho = String::from_utf8_lossy(bytes);
        self.texto.lock().unwrap().push_str(&trecho);
        let id = *self.id.wait();
        self.sessoes.confirmar(id, bytes.len());
        if trecho.contains("\x1b[6n") {
            self.sessoes.escrever(id, "\x1b[1;1R").unwrap();
        }
        Ok(())
    }
    fn encerrada(&self, codigo: u32) {
        *self.codigo.lock().unwrap() = Some(codigo);
    }
}

impl TelaDeTeste {
    fn abrir(comando: ComandoShell) -> (u32, Arc<Self>) {
        let sessoes = Arc::new(GerenciadorSessoes::novo(Box::new(TerminalDoSistema)));
        let tela = Arc::new(Self {
            sessoes: Arc::clone(&sessoes),
            id: OnceLock::new(),
            texto: Mutex::default(),
            codigo: Mutex::default(),
        });
        let pedido = PedidoSessao {
            nome_perfil: "teste".into(),
            comando,
            tamanho: Tamanho { colunas: 100, linhas: 30 },
            janela: "janela-1".into(),
        };
        let saida: Arc<dyn SaidaSessao> = tela.clone();
        let id = sessoes.abrir(pedido, saida).unwrap();
        tela.id.set(id).unwrap();
        (id, tela)
    }

    fn esperar_texto(&self, esperado: &str) {
        let inicio = Instant::now();
        while !self.texto.lock().unwrap().contains(esperado) {
            let texto = self.texto.lock().unwrap().clone();
            assert!(inicio.elapsed() < ESPERA_MAXIMA, "faltou {esperado:?} em {texto:?}");
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn esperar_fim(&self) -> u32 {
        let inicio = Instant::now();
        loop {
            if let Some(codigo) = *self.codigo.lock().unwrap() {
                return codigo;
            }
            assert!(inicio.elapsed() < ESPERA_MAXIMA, "a sessão não terminou");
            thread::sleep(Duration::from_millis(20));
        }
    }
}

fn contexto() -> ContextoShell {
    ContextoShell {
        prompt_kali: true,
        usuario: "ana".into(),
        maquina: "estacao".into(),
        pasta_inicial: std::env::temp_dir(),
        pasta_pedida: None,
        wslenv: None,
    }
}

fn comando_do_perfil(procurado: impl Fn(&OrigemPerfil) -> bool) -> Option<ComandoShell> {
    let perfis: Vec<Perfil> = ShellsDoSistema.locais();
    let perfil = perfis.into_iter().find(|perfil| procurado(&perfil.origem))?;
    Some(montar(&perfil, &contexto()))
}

#[test]
fn programa_inexistente_vira_erro_com_o_nome_do_perfil() {
    let sessoes = GerenciadorSessoes::novo(Box::new(TerminalDoSistema));
    struct Mudo;
    impl SaidaSessao for Mudo {
        fn dados(&self, _: &[u8]) -> Result<(), TelaFechada> {
            Ok(())
        }
        fn encerrada(&self, _: u32) {}
    }
    let pedido = PedidoSessao {
        nome_perfil: "Sumiu".into(),
        comando: ComandoShell {
            programa: PathBuf::from("/nao/existe/shell"),
            argumentos: vec![],
            ambiente: vec![],
            pasta: std::env::temp_dir(),
        },
        tamanho: Tamanho { colunas: 80, linhas: 24 },
        janela: "janela-1".into(),
    };
    let erro = sessoes.abrir(pedido, Arc::new(Mudo)).unwrap_err();
    assert!(erro.to_string().contains("Sumiu"));
}

#[cfg(windows)]
mod windows {
    use super::*;
    use ld_prompt_lib::services::terminal::AbridorTerminal;

    /// Executa os trechos em volta do prompt, sem gravar no histórico, que é o da pessoa.
    fn powershell_com(perfil_do_usuario: &str) -> ComandoShell {
        let mut comando =
            comando_do_perfil(|o| matches!(o, OrigemPerfil::PowerShell { .. })).unwrap();
        let prompt = comando.argumentos.pop().unwrap();
        let sem_historico = "Set-PSReadLineOption -HistorySaveStyle SaveNothing";
        comando.argumentos.push(format!("{perfil_do_usuario} {prompt}; {sem_historico}"));
        comando
    }

    fn powershell() -> ComandoShell {
        powershell_com("")
    }

    #[test]
    fn powershell_mantem_o_prompt_que_o_perfil_do_usuario_definiu() {
        let perfil = "function global:prompt { 'meu-' + (40 + 2) + '> ' };";
        let (id, tela) = TelaDeTeste::abrir(powershell_com(perfil));
        tela.esperar_texto("meu-42>");
        assert!(!tela.texto.lock().unwrap().contains('㉿'));
        tela.sessoes.encerrar(id);
        tela.esperar_fim();
    }

    #[test]
    fn cmd_mostra_o_prompt_do_kali_executa_e_devolve_o_codigo() {
        let comando = comando_do_perfil(|o| matches!(o, OrigemPerfil::Cmd { .. })).unwrap();
        let (id, tela) = TelaDeTeste::abrir(comando);
        tela.esperar_texto("ana㉿estacao");
        tela.esperar_texto("└─");
        tela.sessoes.escrever(id, "echo soma-%OS%-fim\r").unwrap();
        tela.esperar_texto("soma-Windows_NT-fim");
        tela.sessoes.escrever(id, "exit 7\r").unwrap();
        assert_eq!(tela.esperar_fim(), 7);
    }

    #[test]
    fn encerrar_um_shell_vivo_nao_e_tratado_como_falha() {
        let comando = comando_do_perfil(|o| matches!(o, OrigemPerfil::Cmd { .. })).unwrap();
        let tamanho = Tamanho { colunas: 80, linhas: 24 };
        let mut terminal = TerminalDoSistema.abrir(&comando, tamanho).unwrap();
        assert!(terminal.encerrador.encerrar().is_ok());
        assert_eq!(terminal.processo.aguardar().unwrap(), 1);
    }

    #[test]
    fn powershell_so_abrevia_a_pasta_do_proprio_usuario() {
        let comando = powershell();
        let (id, tela) = TelaDeTeste::abrir(comando);
        tela.esperar_texto("PS>");
        // `C:\Windows` começa por `C:\Win`, mas não fica dentro dela.
        let comando = "Set-Variable HOME C:\\Win -Force -Scope Global; cd C:\\Windows\r";
        tela.sessoes.escrever(id, comando).unwrap();
        tela.esperar_texto(": C:\\Windows");
        tela.sessoes.encerrar(id);
        tela.esperar_fim();
    }

    #[test]
    fn powershell_mostra_o_prompt_do_kali_e_aceita_acentos() {
        let comando = powershell();
        let (id, tela) = TelaDeTeste::abrir(comando);
        tela.esperar_texto("㉿");
        tela.esperar_texto("PS>");
        tela.sessoes.escrever(id, "'ação-' + (40 + 2)\r").unwrap();
        tela.esperar_texto("ação-42");
        tela.sessoes.encerrar(id);
        tela.esperar_fim();
    }

    /// Usa a distribuição instalada; na esteira não há WSL e o teste apenas registra isso.
    #[test]
    #[expect(clippy::print_stderr, reason = "explica por que o teste não rodou")]
    fn wsl_mostra_o_prompt_do_kali_dentro_do_linux() {
        let Some(comando) = comando_do_perfil(|o| matches!(o, OrigemPerfil::Wsl { .. })) else {
            eprintln!("sem WSL nesta máquina: teste não executado");
            return;
        };
        let (id, tela) = TelaDeTeste::abrir(comando);
        tela.esperar_texto("㉿");
        tela.sessoes.escrever(id, "echo $((40 + 2))-$COLORTERM\r").unwrap();
        tela.esperar_texto("42-truecolor");
        tela.sessoes.encerrar(id);
        tela.esperar_fim();
    }
}

#[cfg(unix)]
mod linux {
    use super::*;

    fn bash() -> ComandoShell {
        let bash = |o: &OrigemPerfil| matches!(o, OrigemPerfil::ShellPosix { programa } if programa.ends_with("bash"));
        comando_do_perfil(bash).unwrap()
    }

    #[test]
    fn bash_mostra_o_prompt_do_kali_executa_e_devolve_o_codigo() {
        let (id, tela) = TelaDeTeste::abrir(bash());
        tela.esperar_texto("㉿");
        tela.esperar_texto("└─");
        tela.sessoes.escrever(id, "echo $((40 + 2))-$COLORTERM\n").unwrap();
        tela.esperar_texto("42-truecolor");
        tela.sessoes.escrever(id, "exit 7\n").unwrap();
        assert_eq!(tela.esperar_fim(), 7);
    }

    #[test]
    fn programa_em_segundo_plano_nao_prende_o_painel() {
        let (id, tela) = TelaDeTeste::abrir(bash());
        tela.esperar_texto("└─");
        tela.sessoes.escrever(id, "(trap '' HUP; sleep 20) & disown; exit 0\n").unwrap();
        let inicio = Instant::now();
        tela.esperar_fim();
        assert!(inicio.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn encerrar_mata_o_programa_em_primeiro_plano() {
        let (id, tela) = TelaDeTeste::abrir(bash());
        tela.esperar_texto("└─");
        tela.sessoes.escrever(id, "sleep 60\n").unwrap();
        thread::sleep(Duration::from_millis(200));
        tela.sessoes.encerrar(id);
        tela.esperar_fim();
    }
}
