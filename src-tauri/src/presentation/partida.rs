//! O que a linha de comando pede para a janela nova: `ld-prompt [pasta]`.

use std::env;
use std::path::{self, Path, PathBuf};

/// Como uma janela começa.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Partida {
    /// Pasta em que os shells abrem. Sem ela, vale a do usuário.
    pub pasta: Option<PathBuf>,
    /// Algo que o usuário precisa saber sobre a abertura.
    pub aviso: Option<String>,
}

impl Partida {
    /// Lê os argumentos, com o nome do programa na frente, e a pasta de onde ele foi aberto.
    pub fn da_chamada(argumentos: &[String], atual: &Path) -> Self {
        let pedida = argumentos.iter().skip(1).find(|argumento| !argumento.starts_with('-'));
        match pedida {
            Some(pedida) => Self::na_pasta(&atual.join(pedida)),
            None if pastas_de_atalho().iter().any(|pasta| mesma_pasta(pasta, atual)) => {
                Self::default()
            }
            None => Self { pasta: Some(atual.to_owned()), aviso: None },
        }
    }

    fn na_pasta(pedida: &Path) -> Self {
        // Tira o `\.` que o menu do Explorer acrescenta.
        let pasta = path::absolute(pedida).unwrap_or_else(|_| pedida.to_owned());
        if pasta.is_dir() {
            return Self { pasta: Some(pasta), aviso: None };
        }
        let aviso = format!(
            "\"{}\" não é uma pasta. O terminal abriu na sua pasta de usuário.",
            pasta.display()
        );
        Self { pasta: None, aviso: Some(aviso) }
    }
}

/// De onde o Windows abre um programa quando ninguém escolheu a pasta: a do programa, pelo menu
/// Iniciar, e a do sistema, ao abrir como administrador.
fn pastas_de_atalho() -> Vec<PathBuf> {
    let do_programa = env::current_exe().ok().and_then(|programa| Some(programa.parent()?.into()));
    let do_sistema = env::var_os("SystemRoot").map(|raiz| Path::new(&raiz).join("System32"));
    do_programa.into_iter().chain(do_sistema).collect()
}

fn mesma_pasta(uma: &Path, outra: &Path) -> bool {
    if cfg!(windows) {
        uma.as_os_str().eq_ignore_ascii_case(outra.as_os_str())
    } else {
        uma == outra
    }
}

#[cfg(test)]
mod testes {
    use tempfile::tempdir;

    use super::*;

    fn chamada(argumentos: &[&str], atual: &Path) -> Partida {
        let programa = ["ld-prompt"];
        let todos: Vec<String> =
            programa.iter().chain(argumentos).map(ToString::to_string).collect();
        Partida::da_chamada(&todos, atual)
    }

    #[test]
    fn a_pasta_do_argumento_vale_mesmo_relativa() {
        let base = tempdir().unwrap();
        let projeto = base.path().join("meu projeto");
        std::fs::create_dir(&projeto).unwrap();
        let esperada = Partida { pasta: Some(projeto.clone()), aviso: None };
        assert_eq!(chamada(&["meu projeto"], base.path()), esperada);
        assert_eq!(chamada(&[projeto.to_str().unwrap()], Path::new("/")), esperada);
    }

    #[test]
    fn o_ponto_que_o_explorer_acrescenta_some() {
        let base = tempdir().unwrap();
        let com_ponto = base.path().join(".");
        let partida = chamada(&[com_ponto.to_str().unwrap()], Path::new("/"));
        assert_eq!(partida.pasta.unwrap().as_os_str(), base.path().as_os_str());
    }

    #[test]
    fn sem_argumento_comeca_onde_foi_chamado() {
        let base = tempdir().unwrap();
        assert_eq!(chamada(&[], base.path()).pasta.as_deref(), Some(base.path()));
        assert_eq!(chamada(&["--opcao"], base.path()).pasta.as_deref(), Some(base.path()));
    }

    #[test]
    fn aberto_por_um_atalho_comeca_na_pasta_do_usuario() {
        let programa = env::current_exe().unwrap();
        assert_eq!(chamada(&[], programa.parent().unwrap()), Partida::default());
    }

    #[cfg(windows)]
    #[test]
    fn aberto_como_administrador_nao_comeca_na_pasta_do_sistema() {
        let sistema = Path::new(&env::var_os("SystemRoot").unwrap()).join("SYSTEM32");
        assert_eq!(chamada(&[], &sistema), Partida::default());
        assert_eq!(chamada(&[sistema.to_str().unwrap()], &sistema).pasta, Some(sistema));
    }

    #[cfg(windows)]
    #[test]
    fn a_raiz_do_disco_chega_inteira() {
        assert_eq!(chamada(&["C:\\\\."], Path::new("D:\\")).pasta, Some("C:\\".into()));
    }

    #[test]
    fn arquivo_ou_pasta_inexistente_avisa_e_usa_a_do_usuario() {
        let base = tempdir().unwrap();
        std::fs::write(base.path().join("nota.txt"), "").unwrap();
        for pedida in ["nota.txt", "sumiu"] {
            let partida = chamada(&[pedida], base.path());
            assert_eq!(partida.pasta, None);
            assert!(partida.aviso.unwrap().contains(pedida));
        }
    }
}
