//! Servidor salvo pela equipe. Não guarda senha: quem pergunta é o próprio `ssh`.

use serde::{Deserialize, Serialize};

use super::erros::ErroValidacao;
use super::validacao::{faixa, texto_curto};

const MAXIMO_NOME: usize = 60;
const MAXIMO_USUARIO: usize = 64;
/// Limite de um nome de domínio completo no DNS.
const MAXIMO_HOST: usize = 253;
const MAXIMO_CHAVE: usize = 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct ServidorSsh {
    pub id: String,
    pub nome: String,
    pub usuario: String,
    pub host: String,
    pub porta: u16,
    pub chave: Option<String>,
}

impl ServidorSsh {
    /// Confere os campos. `host` e `usuario` seguem lista de caracteres permitidos porque viram
    /// argumento do `ssh`: um valor iniciado por `-` seria lido como opção.
    ///
    /// # Errors
    /// `ErroValidacao` com o primeiro campo recusado.
    pub fn validar(&self) -> Result<(), ErroValidacao> {
        texto_curto("nome", &self.nome, MAXIMO_NOME)?;
        texto_curto("usuario", &self.usuario, MAXIMO_USUARIO)?;
        somente_permitidos("usuario", &self.usuario, "._-\\$")?;
        texto_curto("host", &self.host, MAXIMO_HOST)?;
        somente_permitidos("host", &self.host, ".-:%_")?;
        faixa("porta", &self.porta, &(1..=u16::MAX))?;
        match &self.chave {
            Some(chave) => texto_curto("chave", chave, MAXIMO_CHAVE),
            None => Ok(()),
        }
    }

    /// Destino no formato `usuario@host`.
    pub fn destino(&self) -> String {
        format!("{}@{}", self.usuario, self.host)
    }
}

/// Aceita letras e números ASCII mais os `simbolos`, e nunca um `-` no início.
fn somente_permitidos(campo: &str, valor: &str, simbolos: &str) -> Result<(), ErroValidacao> {
    let permitido = |c: char| c.is_ascii_alphanumeric() || simbolos.contains(c);
    if valor.starts_with('-') || !valor.chars().all(permitido) {
        return Err(ErroValidacao::novo(campo, "Use só letras, números e pontuação de endereço."));
    }
    Ok(())
}

#[cfg(test)]
pub(crate) mod testes {
    use super::*;

    pub(crate) fn servidor() -> ServidorSsh {
        ServidorSsh {
            id: "srv-1".into(),
            nome: "Homologação".into(),
            usuario: "deploy".into(),
            host: "homologacao.exemplo.test".into(),
            porta: 22,
            chave: None,
        }
    }

    fn campo_recusado(servidor: &ServidorSsh) -> String {
        servidor.validar().unwrap_err().campo
    }

    #[test]
    fn aceita_nome_de_dominio_ipv4_e_ipv6() {
        for host in ["servidor", "a-b.exemplo.test", "192.0.2.10", "2001:db8::1", "fe80::1%eth0"] {
            let valido = ServidorSsh { host: host.into(), ..servidor() };
            assert_eq!(valido.validar(), Ok(()), "{host}");
        }
    }

    #[test]
    fn recusa_host_que_viraria_opcao_ou_comando() {
        for host in
            ["-oProxyCommand=calc", "", " ", "a b", "a;b", "a$(b)", "a\nb", "a@b", "a/b", "ç"]
        {
            let invalido = ServidorSsh { host: host.into(), ..servidor() };
            assert_eq!(campo_recusado(&invalido), "host", "{host:?}");
        }
    }

    #[test]
    fn recusa_host_maior_que_o_limite_do_dns() {
        let invalido = ServidorSsh { host: "a".repeat(254), ..servidor() };
        assert_eq!(campo_recusado(&invalido), "host");
    }

    #[test]
    fn aceita_usuario_local_e_de_dominio() {
        for usuario in ["root", "ana.silva", "svc_app-1", "EMPRESA\\ana", "maquina$"] {
            let valido = ServidorSsh { usuario: usuario.into(), ..servidor() };
            assert_eq!(valido.validar(), Ok(()), "{usuario}");
        }
    }

    #[test]
    fn recusa_usuario_que_viraria_opcao_ou_comando() {
        for usuario in ["-l", "", "a b", "a@b", "a;b", "a`b`"] {
            let invalido = ServidorSsh { usuario: usuario.into(), ..servidor() };
            assert_eq!(campo_recusado(&invalido), "usuario", "{usuario:?}");
        }
    }

    #[test]
    fn recusa_porta_zero() {
        assert_eq!(campo_recusado(&ServidorSsh { porta: 0, ..servidor() }), "porta");
    }

    #[test]
    fn recusa_nome_vazio_e_chave_com_quebra_de_linha() {
        assert_eq!(campo_recusado(&ServidorSsh { nome: "  ".into(), ..servidor() }), "nome");
        let chave = Some("C:\\chave\n-o".into());
        assert_eq!(campo_recusado(&ServidorSsh { chave, ..servidor() }), "chave");
    }

    #[test]
    fn monta_o_destino() {
        assert_eq!(servidor().destino(), "deploy@homologacao.exemplo.test");
    }
}
