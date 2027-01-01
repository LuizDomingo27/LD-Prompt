//! Tema criado pelo usuário. Os temas de fábrica vivem na tela, que é quem os desenha.

use serde::{Deserialize, Serialize};

use super::erros::ErroValidacao;
use super::validacao::texto_curto;

/// As 16 cores ANSI: 8 normais e 8 intensas.
pub const QUANTIDADE_CORES: usize = 16;
const MAXIMO_NOME: usize = 40;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct Tema {
    pub id: String,
    pub nome: String,
    pub fundo: String,
    pub texto: String,
    pub cursor: String,
    pub selecao: String,
    pub cores: Vec<String>,
}

impl Tema {
    /// Confere o nome e se toda cor está no formato `#rrggbb`.
    ///
    /// # Errors
    /// `ErroValidacao` com o primeiro campo recusado.
    pub fn validar(&self) -> Result<(), ErroValidacao> {
        texto_curto("nome", &self.nome, MAXIMO_NOME)?;
        cor("fundo", &self.fundo)?;
        cor("texto", &self.texto)?;
        cor("cursor", &self.cursor)?;
        cor("selecao", &self.selecao)?;
        if self.cores.len() != QUANTIDADE_CORES {
            let mensagem = format!("O tema precisa de {QUANTIDADE_CORES} cores.");
            return Err(ErroValidacao::novo("cores", mensagem));
        }
        self.cores.iter().try_for_each(|valor| cor("cores", valor))
    }
}

fn cor(campo: &str, valor: &str) -> Result<(), ErroValidacao> {
    let digitos = valor.strip_prefix('#').unwrap_or_default();
    if digitos.len() == 6 && digitos.chars().all(|c| c.is_ascii_hexdigit()) {
        return Ok(());
    }
    Err(ErroValidacao::novo(campo, "Use uma cor no formato #rrggbb."))
}

#[cfg(test)]
pub(crate) mod testes {
    use super::*;

    pub(crate) fn tema() -> Tema {
        Tema {
            id: "tema-1".into(),
            nome: "Da equipe".into(),
            fundo: "#23252e".into(),
            texto: "#FFFFFF".into(),
            cursor: "#ffffff".into(),
            selecao: "#2777ff".into(),
            cores: vec!["#1f2229".into(); QUANTIDADE_CORES],
        }
    }

    #[test]
    fn aceita_cores_em_hexadecimal() {
        assert_eq!(tema().validar(), Ok(()));
    }

    #[test]
    fn recusa_cor_fora_do_formato() {
        for cor in ["", "red", "#fff", "#12345g", "#1234567", "url(x)", "#ffffff;color:red"] {
            let invalido = Tema { fundo: cor.into(), ..tema() };
            assert_eq!(invalido.validar().unwrap_err().campo, "fundo", "{cor:?}");
        }
    }

    #[test]
    fn recusa_paleta_incompleta_ou_com_cor_invalida() {
        let incompleta = Tema { cores: vec!["#1f2229".into(); 15], ..tema() };
        assert_eq!(incompleta.validar().unwrap_err().campo, "cores");

        let mut com_erro = tema();
        com_erro.cores[9] = "azul".into();
        assert_eq!(com_erro.validar().unwrap_err().campo, "cores");
    }

    #[test]
    fn recusa_nome_vazio() {
        assert_eq!(Tema { nome: String::new(), ..tema() }.validar().unwrap_err().campo, "nome");
    }
}
