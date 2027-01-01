//! Lista do que o terminal pode abrir: shells desta máquina e servidores salvos.

use std::path::PathBuf;

use crate::domain::configuracao::Configuracoes;
use crate::domain::erros::ErroAplicacao;
use crate::domain::perfil::Perfil;

pub trait DetectorShells: Send + Sync {
    /// Shells instalados, com o preferido do sistema primeiro.
    fn locais(&self) -> Vec<Perfil>;
    /// Caminho do cliente `ssh`.
    fn ssh(&self) -> PathBuf;
}

pub struct CatalogoPerfis {
    detector: Box<dyn DetectorShells>,
}

impl CatalogoPerfis {
    pub fn novo(detector: Box<dyn DetectorShells>) -> Self {
        Self { detector }
    }

    /// Shells locais primeiro, depois os servidores na ordem em que foram salvos.
    pub fn listar(&self, configuracoes: &Configuracoes) -> Vec<Perfil> {
        let ssh = self.detector.ssh();
        let servidores = configuracoes.servidores.iter();
        let remotos = servidores.map(|servidor| Perfil::de_servidor(servidor, ssh.clone()));
        self.detector.locais().into_iter().chain(remotos).collect()
    }

    /// # Errors
    /// `PerfilNaoEncontrado` quando o shell foi desinstalado ou o servidor removido.
    pub fn localizar(
        &self,
        id: &str,
        configuracoes: &Configuracoes,
    ) -> Result<Perfil, ErroAplicacao> {
        let mut perfis = self.listar(configuracoes).into_iter();
        perfis
            .find(|perfil| perfil.id == id)
            .ok_or_else(|| ErroAplicacao::PerfilNaoEncontrado(id.to_owned()))
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::domain::perfil::{OrigemPerfil, TipoPerfil};
    use crate::domain::servidor_ssh;

    struct MaquinaFalsa;
    impl DetectorShells for MaquinaFalsa {
        fn locais(&self) -> Vec<Perfil> {
            let origem = OrigemPerfil::ShellPosix { programa: "/bin/bash".into() };
            vec![Perfil { id: "shell:bash".into(), nome: "Bash".into(), origem }]
        }
        fn ssh(&self) -> PathBuf {
            "/usr/bin/ssh".into()
        }
    }

    fn cenario() -> (CatalogoPerfis, Configuracoes) {
        let servidores = vec![servidor_ssh::testes::servidor()];
        let configuracoes = Configuracoes { servidores, ..Configuracoes::default() };
        (CatalogoPerfis::novo(Box::new(MaquinaFalsa)), configuracoes)
    }

    #[test]
    fn lista_shells_e_depois_servidores_sem_expor_caminhos() {
        let (catalogo, configuracoes) = cenario();
        let resumos: Vec<_> = catalogo.listar(&configuracoes).iter().map(Perfil::resumo).collect();
        assert_eq!(resumos[0].id, "shell:bash");
        assert_eq!(resumos[0].tipo, TipoPerfil::Local);
        assert_eq!(resumos[1].id, "ssh:srv-1");
        assert_eq!(resumos[1].nome, "Homologação");
        assert_eq!(resumos[1].tipo, TipoPerfil::Ssh);
    }

    #[test]
    fn localiza_pelo_identificador() {
        let (catalogo, configuracoes) = cenario();
        let perfil = catalogo.localizar("ssh:srv-1", &configuracoes).unwrap();
        assert!(matches!(perfil.origem, OrigemPerfil::Ssh { programa, .. }
            if programa.ends_with("ssh")));
    }

    #[test]
    fn avisa_quando_o_perfil_sumiu() {
        let (catalogo, configuracoes) = cenario();
        let erro = catalogo.localizar("wsl:Antiga", &configuracoes).unwrap_err();
        assert!(matches!(erro, ErroAplicacao::PerfilNaoEncontrado(id) if id == "wsl:Antiga"));
    }
}
