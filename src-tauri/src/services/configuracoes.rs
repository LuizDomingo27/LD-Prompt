//! Ler e salvar o que o usuário personalizou.

use std::sync::Mutex;

use crate::domain::configuracao::Configuracoes;
use crate::domain::erros::ErroAplicacao;
use crate::shared::travar;

/// Resultado da leitura. O `aviso` existe quando o arquivo salvo não pôde ser usado.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Leitura {
    pub configuracoes: Configuracoes,
    pub aviso: Option<String>,
}

pub trait RepositorioConfiguracoes: Send + Sync {
    /// Sempre há uma configuração para usar: se a salva não serve, a de fábrica, com aviso.
    fn carregar(&self) -> Leitura;

    /// # Errors
    /// `SalvarConfiguracao` quando o disco recusa, ou `ConfiguracaoMudou` quando outro processo
    /// gravou depois da última leitura.
    fn salvar(&self, configuracoes: &Configuracoes) -> Result<(), ErroAplicacao>;
}

pub struct ServicoConfiguracoes {
    repositorio: Box<dyn RepositorioConfiguracoes>,
    atual: Mutex<Option<Configuracoes>>,
}

impl ServicoConfiguracoes {
    pub fn novo(repositorio: Box<dyn RepositorioConfiguracoes>) -> Self {
        Self { repositorio, atual: Mutex::new(None) }
    }

    /// Lê do disco e guarda como configuração em uso.
    pub fn carregar(&self) -> Leitura {
        let mut atual = travar(&self.atual);
        let leitura = self.repositorio.carregar();
        *atual = Some(leitura.configuracoes.clone());
        leitura
    }

    /// Configuração em uso; lê do disco na primeira vez.
    pub fn atual(&self) -> Configuracoes {
        let em_uso = travar(&self.atual).clone();
        em_uso.unwrap_or_else(|| self.carregar().configuracoes)
    }

    /// Confere, salva e passa a usar. Se algo falhar, a configuração em uso não muda.
    ///
    /// # Errors
    /// `Validacao` com o campo recusado, `SalvarConfiguracao` ou `ConfiguracaoMudou`.
    pub fn salvar(&self, novas: Configuracoes) -> Result<(), ErroAplicacao> {
        novas.validar()?;
        // A trava cobre a gravação: duas janelas salvando juntas não misturam o arquivo.
        let mut atual = travar(&self.atual);
        self.repositorio.salvar(&novas)?;
        *atual = Some(novas);
        Ok(())
    }
}

#[cfg(test)]
mod testes {
    use std::sync::Arc;

    use super::*;

    #[derive(Clone, Default)]
    struct Memoria {
        gravado: Arc<Mutex<Option<Configuracoes>>>,
        disco_cheio: bool,
    }

    impl RepositorioConfiguracoes for Memoria {
        fn carregar(&self) -> Leitura {
            let configuracoes = travar(&self.gravado).clone().unwrap_or_default();
            Leitura { configuracoes, aviso: None }
        }
        fn salvar(&self, configuracoes: &Configuracoes) -> Result<(), ErroAplicacao> {
            if self.disco_cheio {
                return Err(ErroAplicacao::SalvarConfiguracao("disco cheio".into()));
            }
            *travar(&self.gravado) = Some(configuracoes.clone());
            Ok(())
        }
    }

    fn com_fonte(tamanho: u8) -> Configuracoes {
        let mut configuracoes = Configuracoes::default();
        configuracoes.aparencia.tamanho_fonte = tamanho;
        configuracoes
    }

    #[test]
    fn salva_e_passa_a_usar() {
        let memoria = Memoria::default();
        let servico = ServicoConfiguracoes::novo(Box::new(memoria.clone()));
        servico.salvar(com_fonte(20)).unwrap();
        assert_eq!(servico.atual(), com_fonte(20));
        assert_eq!(*travar(&memoria.gravado), Some(com_fonte(20)));
    }

    #[test]
    fn valor_invalido_nao_chega_ao_disco() {
        let memoria = Memoria::default();
        let servico = ServicoConfiguracoes::novo(Box::new(memoria.clone()));
        let erro = servico.salvar(com_fonte(200)).unwrap_err();
        assert!(matches!(erro, ErroAplicacao::Validacao(e) if e.campo == "aparencia.tamanhoFonte"));
        assert_eq!(*travar(&memoria.gravado), None);
    }

    #[test]
    fn falha_no_disco_mantem_a_configuracao_em_uso() {
        let memoria = Memoria { disco_cheio: true, ..Memoria::default() };
        let servico = ServicoConfiguracoes::novo(Box::new(memoria));
        assert!(servico.salvar(com_fonte(20)).is_err());
        assert_eq!(servico.atual(), Configuracoes::default());
    }
}
