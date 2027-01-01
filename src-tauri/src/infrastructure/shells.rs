//! Descobre os shells instalados nesta máquina.

use std::env;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use crate::domain::perfil::{OrigemPerfil, Perfil};
use crate::services::perfis::DetectorShells;

pub struct ShellsDoSistema;

/// Procura o programa nas pastas do `PATH`, nunca na pasta atual.
fn procurar_no_path(nome: &str, path: &OsStr) -> Option<PathBuf> {
    env::split_paths(path)
        .filter(|pasta| pasta.is_absolute())
        .map(|pasta| pasta.join(nome))
        .find(|programa| programa.is_file())
}

fn procurar(nome: &str) -> Option<PathBuf> {
    procurar_no_path(nome, &env::var_os("PATH")?)
}

/// Tira as distribuições internas de ferramentas, que não têm um shell para usar.
#[cfg(any(windows, test))]
fn distribuicoes_utilizaveis(nomes: impl IntoIterator<Item = String>) -> Vec<String> {
    nomes.into_iter().filter(|nome| !nome.starts_with("docker-desktop")).collect()
}

#[cfg(windows)]
impl DetectorShells for ShellsDoSistema {
    fn locais(&self) -> Vec<Perfil> {
        windows::shells()
    }

    fn ssh(&self) -> PathBuf {
        let do_windows = windows::pasta_do_sistema().join("OpenSSH").join("ssh.exe");
        if do_windows.is_file() {
            return do_windows;
        }
        procurar("ssh.exe").unwrap_or_else(|| "ssh.exe".into())
    }
}

#[cfg(unix)]
impl DetectorShells for ShellsDoSistema {
    fn locais(&self) -> Vec<Perfil> {
        linux::shells()
    }

    fn ssh(&self) -> PathBuf {
        procurar("ssh").unwrap_or_else(|| "ssh".into())
    }
}

#[cfg(windows)]
mod windows {
    use windows_registry::CURRENT_USER;

    use super::*;

    const CHAVE_WSL: &str = r"Software\Microsoft\Windows\CurrentVersion\Lxss";

    pub fn pasta_do_sistema() -> PathBuf {
        let raiz = env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
        PathBuf::from(raiz).join("System32")
    }

    pub fn shells() -> Vec<Perfil> {
        let sistema = pasta_do_sistema();
        let classico = sistema.join(r"WindowsPowerShell\v1.0\powershell.exe");
        let powershell = [
            ("shell:pwsh", "PowerShell 7", procurar("pwsh.exe")),
            ("shell:powershell", "PowerShell", existente(classico)),
        ];
        let cmd = existente(sistema.join("cmd.exe"));
        let do_windows = powershell
            .into_iter()
            .filter_map(|(id, nome, programa)| {
                Some(perfil(id, nome, OrigemPerfil::PowerShell { programa: programa? }))
            })
            .chain(cmd.map(|programa| {
                perfil("shell:cmd", "Prompt de Comando", OrigemPerfil::Cmd { programa })
            }));
        do_windows.chain(wsl(&sistema.join("wsl.exe"))).collect()
    }

    fn wsl(programa: &Path) -> Vec<Perfil> {
        if !programa.is_file() {
            return Vec::new();
        }
        let distribuicoes = distribuicoes_utilizaveis(distribuicoes_instaladas());
        let criar = |distribuicao: String| {
            let id = format!("wsl:{distribuicao}");
            let nome = distribuicao.clone();
            perfil(&id, &nome, OrigemPerfil::Wsl { programa: programa.into(), distribuicao })
        };
        distribuicoes.into_iter().map(criar).collect()
    }

    /// O registro responde na hora; `wsl --list` demoraria a cada menu aberto.
    fn distribuicoes_instaladas() -> Vec<String> {
        let Ok(raiz) = CURRENT_USER.open(CHAVE_WSL) else {
            return Vec::new();
        };
        let Ok(chaves) = raiz.keys() else {
            return Vec::new();
        };
        chaves
            .filter_map(|chave| raiz.open(chave).ok()?.get_string("DistributionName").ok())
            .collect()
    }
}

#[cfg(unix)]
mod linux {
    use super::*;

    const CONHECIDOS: [(&str, &str); 3] = [("bash", "Bash"), ("zsh", "Zsh"), ("fish", "Fish")];

    /// O shell de login do usuário primeiro, depois os outros instalados.
    pub fn shells() -> Vec<Perfil> {
        let login = env::var_os("SHELL").map(PathBuf::from).and_then(existente);
        let nome_login = login.as_deref().map(nome_do_programa).unwrap_or_default();
        let outros = CONHECIDOS
            .iter()
            .filter(|(nome, _)| *nome != nome_login)
            .filter_map(|(nome, _)| procurar(nome));
        let powershell = procurar("pwsh").map(|programa| {
            perfil("shell:pwsh", "PowerShell 7", OrigemPerfil::PowerShell { programa })
        });
        login.into_iter().chain(outros).map(posix).chain(powershell).collect()
    }

    fn posix(programa: PathBuf) -> Perfil {
        let arquivo = nome_do_programa(&programa);
        let conhecido = CONHECIDOS.iter().find(|(nome, _)| *nome == arquivo);
        let nome = conhecido.map_or(arquivo.clone(), |(_, nome)| (*nome).to_owned());
        perfil(&format!("shell:{arquivo}"), &nome, OrigemPerfil::ShellPosix { programa })
    }

    fn nome_do_programa(programa: &Path) -> String {
        programa.file_name().unwrap_or_default().to_string_lossy().into_owned()
    }
}

fn perfil(id: &str, nome: &str, origem: OrigemPerfil) -> Perfil {
    Perfil { id: id.to_owned(), nome: nome.to_owned(), origem }
}

fn existente(programa: PathBuf) -> Option<PathBuf> {
    programa.is_file().then_some(programa)
}

#[cfg(test)]
mod testes {
    use std::fs;

    use tempfile::tempdir;

    use super::*;

    #[test]
    fn encontra_o_programa_na_ordem_do_path() {
        let (vazia, com_shell) = (tempdir().unwrap(), tempdir().unwrap());
        let programa = com_shell.path().join("meushell");
        fs::write(&programa, "").unwrap();
        let path = env::join_paths([vazia.path(), com_shell.path()]).unwrap();
        assert_eq!(procurar_no_path("meushell", &path), Some(programa));
        assert_eq!(procurar_no_path("outro", &path), None);
    }

    #[test]
    fn ignora_entrada_relativa_do_path() {
        let path = env::join_paths(["", ".", "src"]).unwrap();
        assert_eq!(procurar_no_path("main.rs", &path), None);
    }

    #[test]
    fn esconde_as_distribuicoes_internas_do_docker() {
        let nomes = ["Ubuntu-24.04", "docker-desktop", "docker-desktop-data", "kali-linux"];
        let restantes = distribuicoes_utilizaveis(nomes.map(str::to_owned));
        assert_eq!(restantes, ["Ubuntu-24.04", "kali-linux"]);
    }

    #[test]
    fn esta_maquina_tem_ao_menos_um_shell_e_ids_unicos() {
        let perfis = ShellsDoSistema.locais();
        assert!(!perfis.is_empty());
        let mut ids: Vec<_> = perfis.iter().map(|perfil| perfil.id.clone()).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), perfis.len());
    }
}
