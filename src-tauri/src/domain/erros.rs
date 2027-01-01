//! Erros do domínio. As mensagens são as que o usuário lê; a causa técnica vai só para o log.

use thiserror::Error;

/// Causa original de uma falha, guardada para o log.
pub type Causa = Box<dyn std::error::Error + Send + Sync>;

/// Campo da configuração recusado, com o motivo.
#[derive(Debug, Clone, PartialEq, Eq, Error)]
#[error("{mensagem}")]
pub struct ErroValidacao {
    pub campo: String,
    pub mensagem: String,
}

impl ErroValidacao {
    pub fn novo(campo: impl Into<String>, mensagem: impl Into<String>) -> Self {
        Self { campo: campo.into(), mensagem: mensagem.into() }
    }
}

/// Falhas que o aplicativo sabe explicar.
#[derive(Debug, Error)]
pub enum ErroAplicacao {
    #[error(transparent)]
    Validacao(#[from] ErroValidacao),

    #[error("O perfil \"{0}\" não está mais disponível nesta máquina.")]
    PerfilNaoEncontrado(String),

    #[error("Esta sessão já foi encerrada.")]
    SessaoNaoEncontrada(u32),

    #[error("Não foi possível abrir \"{perfil}\".")]
    AbrirTerminal {
        perfil: String,
        #[source]
        causa: Causa,
    },

    #[error("Não foi possível falar com o shell desta sessão.")]
    ComunicacaoComShell(#[source] Causa),

    #[error("O texto enviado é grande demais.")]
    EntradaGrandeDemais,

    #[error("Não foi possível salvar as configurações.")]
    SalvarConfiguracao(#[source] Causa),

    #[error("As configurações mudaram fora desta janela. Feche o LD-Prompt e abra de novo.")]
    ConfiguracaoMudou,

    #[error("Não foi possível abrir outra janela.")]
    AbrirJanela(#[source] Causa),
}
