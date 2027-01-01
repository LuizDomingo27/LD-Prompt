//! Erro no formato que a tela recebe: explica ao usuário e não revela detalhe interno.

use std::error::Error;

use serde::Serialize;

use crate::domain::erros::ErroAplicacao;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum CodigoErro {
    Validacao,
    PerfilNaoEncontrado,
    SessaoNaoEncontrada,
    Interno,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct ErroApi {
    pub codigo: CodigoErro,
    pub campo: Option<String>,
    pub mensagem: String,
}

impl From<ErroAplicacao> for ErroApi {
    /// Registra a causa técnica, que só existe aqui, e devolve a mensagem do usuário.
    fn from(erro: ErroAplicacao) -> Self {
        let (codigo, campo) = match &erro {
            ErroAplicacao::Validacao(validacao) => {
                (CodigoErro::Validacao, Some(validacao.campo.clone()))
            }
            ErroAplicacao::EntradaGrandeDemais => (CodigoErro::Validacao, None),
            ErroAplicacao::PerfilNaoEncontrado(_) => (CodigoErro::PerfilNaoEncontrado, None),
            ErroAplicacao::SessaoNaoEncontrada(_) => (CodigoErro::SessaoNaoEncontrada, None),
            ErroAplicacao::AbrirTerminal { .. }
            | ErroAplicacao::ComunicacaoComShell(_)
            | ErroAplicacao::SalvarConfiguracao(_)
            | ErroAplicacao::ConfiguracaoMudou
            | ErroAplicacao::AbrirJanela(_) => (CodigoErro::Interno, None),
        };
        if codigo == CodigoErro::Interno {
            log::error!("{}", com_causas(&erro));
        }
        Self { codigo, campo, mensagem: erro.to_string() }
    }
}

fn com_causas(erro: &dyn Error) -> String {
    match erro.source() {
        Some(causa) => format!("{erro} Causa: {}", com_causas(causa)),
        None => erro.to_string(),
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::domain::erros::ErroValidacao;

    #[test]
    fn erro_de_validacao_aponta_o_campo() {
        let erro = ErroApi::from(ErroAplicacao::from(ErroValidacao::novo("host", "Recusado.")));
        assert_eq!(erro.codigo, CodigoErro::Validacao);
        assert_eq!(erro.campo.as_deref(), Some("host"));
        assert_eq!(erro.mensagem, "Recusado.");
    }

    #[test]
    fn causa_tecnica_vai_para_o_log_e_nao_para_a_tela() {
        let interno = ErroAplicacao::SalvarConfiguracao("C:\\segredo: acesso negado".into());
        assert!(com_causas(&interno).contains("acesso negado"));
        let erro = ErroApi::from(interno);
        assert_eq!(erro.codigo, CodigoErro::Interno);
        assert!(!erro.mensagem.contains("segredo"));
    }
}
