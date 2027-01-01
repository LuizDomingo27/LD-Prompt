//! Tudo o que o usuário personaliza, com os valores de fábrica iguais aos do Kali.

use std::collections::{BTreeMap, HashSet};
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::erros::ErroValidacao;
use super::servidor_ssh::ServidorSsh;
use super::tema::Tema;
use super::validacao::{faixa, texto_curto};

pub const VERSAO_CONFIGURACAO: u32 = 1;
pub const TAMANHO_FONTE: RangeInclusive<u8> = 8..=40;
pub const ALTURA_LINHA: RangeInclusive<u8> = 100..=200;
pub const OPACIDADE: RangeInclusive<u8> = 30..=100;
pub const LINHAS_HISTORICO: RangeInclusive<u32> = 0..=100_000;
pub const MAXIMO_SERVIDORES: usize = 500;
pub const MAXIMO_TEMAS: usize = 50;
pub const MAXIMO_ATALHOS: usize = 100;
const MAXIMO_TEXTO_ATALHO: usize = 40;
const MAXIMO_IDENTIFICADOR: usize = 80;
const MAXIMO_FONTE: usize = 60;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum FormatoCursor {
    Bloco,
    Barra,
    Sublinhado,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase", default)]
pub struct Aparencia {
    pub tema_id: String,
    pub acompanhar_sistema: bool,
    pub fonte: String,
    pub tamanho_fonte: u8,
    /// Altura da linha, em porcentagem do tamanho da fonte.
    pub altura_linha: u8,
    /// Opacidade da janela, em porcentagem.
    pub opacidade: u8,
    pub cursor: FormatoCursor,
    pub cursor_piscante: bool,
    pub ocultar_aba_unica: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase", default)]
pub struct Comportamento {
    pub perfil_padrao: Option<String>,
    pub linhas_historico: u32,
    pub prompt_kali: bool,
    pub confirmar_colagem: bool,
    pub copiar_ao_selecionar: bool,
    pub confirmar_fechamento: bool,
}

/// Configuração completa. Campo ausente no arquivo recebe o valor de fábrica, e é assim que um
/// arquivo antigo continua valendo depois de uma atualização.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase", default)]
pub struct Configuracoes {
    pub versao: u32,
    pub aparencia: Aparencia,
    pub comportamento: Comportamento,
    /// Só os atalhos que o usuário trocou: ação → teclas. Texto vazio desliga o atalho.
    pub atalhos: BTreeMap<String, String>,
    pub temas: Vec<Tema>,
    pub servidores: Vec<ServidorSsh>,
}

impl Default for Aparencia {
    fn default() -> Self {
        Self {
            tema_id: "kali-dark".into(),
            acompanhar_sistema: false,
            fonte: "Fira Code".into(),
            tamanho_fonte: 14,
            altura_linha: 100,
            opacidade: 95,
            cursor: FormatoCursor::Bloco,
            cursor_piscante: false,
            ocultar_aba_unica: true,
        }
    }
}

impl Default for Comportamento {
    fn default() -> Self {
        Self {
            perfil_padrao: None,
            linhas_historico: 10_000,
            prompt_kali: true,
            confirmar_colagem: true,
            copiar_ao_selecionar: false,
            confirmar_fechamento: true,
        }
    }
}

impl Default for Configuracoes {
    fn default() -> Self {
        Self {
            versao: VERSAO_CONFIGURACAO,
            aparencia: Aparencia::default(),
            comportamento: Comportamento::default(),
            atalhos: BTreeMap::new(),
            temas: Vec::new(),
            servidores: Vec::new(),
        }
    }
}

impl Configuracoes {
    /// Confere todos os campos antes de salvar ou usar.
    ///
    /// # Errors
    /// `ErroValidacao` com o caminho do primeiro campo recusado, como `servidores.0.host`.
    pub fn validar(&self) -> Result<(), ErroValidacao> {
        if self.versao > VERSAO_CONFIGURACAO {
            let mensagem = "As configurações são de uma versão mais nova do aplicativo.";
            return Err(ErroValidacao::novo("versao", mensagem));
        }
        self.aparencia.validar()?;
        self.comportamento.validar()?;
        validar_atalhos(&self.atalhos)?;
        limite("temas", self.temas.len(), MAXIMO_TEMAS)?;
        identificadores_unicos("temas", self.temas.iter().map(|tema| tema.id.as_str()))?;
        validar_itens("temas", &self.temas, Tema::validar)?;
        limite("servidores", self.servidores.len(), MAXIMO_SERVIDORES)?;
        let ids = self.servidores.iter().map(|servidor| servidor.id.as_str());
        identificadores_unicos("servidores", ids)?;
        validar_itens("servidores", &self.servidores, ServidorSsh::validar)
    }
}

impl Aparencia {
    fn validar(&self) -> Result<(), ErroValidacao> {
        texto_curto("aparencia.temaId", &self.tema_id, MAXIMO_IDENTIFICADOR)?;
        texto_curto("aparencia.fonte", &self.fonte, MAXIMO_FONTE)?;
        let permitido = |c: char| c.is_alphanumeric() || " -_.".contains(c);
        if !self.fonte.chars().all(permitido) {
            let mensagem = "Use só letras, números, espaço e hífen no nome da fonte.";
            return Err(ErroValidacao::novo("aparencia.fonte", mensagem));
        }
        faixa("aparencia.tamanhoFonte", &self.tamanho_fonte, &TAMANHO_FONTE)?;
        faixa("aparencia.alturaLinha", &self.altura_linha, &ALTURA_LINHA)?;
        faixa("aparencia.opacidade", &self.opacidade, &OPACIDADE)
    }
}

impl Comportamento {
    fn validar(&self) -> Result<(), ErroValidacao> {
        if let Some(perfil) = &self.perfil_padrao {
            texto_curto("comportamento.perfilPadrao", perfil, MAXIMO_IDENTIFICADOR)?;
        }
        faixa("comportamento.linhasHistorico", &self.linhas_historico, &LINHAS_HISTORICO)
    }
}

/// O formato das teclas e os conflitos são conferidos na tela, que conhece as ações.
fn validar_atalhos(atalhos: &BTreeMap<String, String>) -> Result<(), ErroValidacao> {
    limite("atalhos", atalhos.len(), MAXIMO_ATALHOS)?;
    for (acao, teclas) in atalhos {
        texto_curto("atalhos", acao, MAXIMO_TEXTO_ATALHO)?;
        if !teclas.is_empty() {
            texto_curto(&format!("atalhos.{acao}"), teclas, MAXIMO_TEXTO_ATALHO)?;
        }
    }
    Ok(())
}

fn limite(campo: &str, quantidade: usize, maximo: usize) -> Result<(), ErroValidacao> {
    if quantidade > maximo {
        return Err(ErroValidacao::novo(campo, format!("O limite é de {maximo} itens.")));
    }
    Ok(())
}

fn validar_itens<T>(
    lista: &str,
    itens: &[T],
    validar: impl Fn(&T) -> Result<(), ErroValidacao>,
) -> Result<(), ErroValidacao> {
    for (posicao, item) in itens.iter().enumerate() {
        validar(item).map_err(|erro| ErroValidacao {
            campo: format!("{lista}.{posicao}.{}", erro.campo),
            ..erro
        })?;
    }
    Ok(())
}

fn identificadores_unicos<'a>(
    lista: &str,
    ids: impl Iterator<Item = &'a str>,
) -> Result<(), ErroValidacao> {
    let mut vistos = HashSet::new();
    for (posicao, id) in ids.enumerate() {
        let campo = format!("{lista}.{posicao}.id");
        texto_curto(&campo, id, MAXIMO_IDENTIFICADOR)?;
        if !vistos.insert(id) {
            return Err(ErroValidacao::novo(campo, "Há dois itens com o mesmo identificador."));
        }
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::domain::{servidor_ssh, tema};

    fn campo_recusado(alterar: impl FnOnce(&mut Configuracoes)) -> String {
        let mut configuracoes = Configuracoes::default();
        alterar(&mut configuracoes);
        configuracoes.validar().unwrap_err().campo
    }

    #[test]
    fn valores_de_fabrica_sao_validos_e_iguais_aos_do_kali() {
        let fabrica = Configuracoes::default();
        assert_eq!(fabrica.validar(), Ok(()));
        assert_eq!(fabrica.aparencia.tema_id, "kali-dark");
        assert_eq!(fabrica.aparencia.fonte, "Fira Code");
        assert_eq!(fabrica.aparencia.opacidade, 95);
        assert!(fabrica.comportamento.prompt_kali);
    }

    #[test]
    fn arquivo_antigo_recebe_os_campos_que_faltam() {
        let lido: Configuracoes =
            serde_json::from_str(r#"{"aparencia":{"tamanhoFonte":18}}"#).unwrap();
        assert_eq!(lido.aparencia.tamanho_fonte, 18);
        assert_eq!(lido.aparencia.fonte, "Fira Code");
        assert_eq!(lido.comportamento, Comportamento::default());
    }

    #[test]
    fn recusa_numeros_fora_da_faixa() {
        assert_eq!(campo_recusado(|c| c.aparencia.tamanho_fonte = 7), "aparencia.tamanhoFonte");
        assert_eq!(campo_recusado(|c| c.aparencia.tamanho_fonte = 41), "aparencia.tamanhoFonte");
        assert_eq!(campo_recusado(|c| c.aparencia.opacidade = 29), "aparencia.opacidade");
        assert_eq!(campo_recusado(|c| c.aparencia.altura_linha = 99), "aparencia.alturaLinha");
        let historico = |c: &mut Configuracoes| c.comportamento.linhas_historico = 100_001;
        assert_eq!(campo_recusado(historico), "comportamento.linhasHistorico");
    }

    #[test]
    fn recusa_fonte_que_escaparia_para_o_css() {
        for fonte in ["", "Fira\"; color: red", "a;b", "a{b"] {
            let campo = campo_recusado(|c| c.aparencia.fonte = fonte.into());
            assert_eq!(campo, "aparencia.fonte", "{fonte:?}");
        }
    }

    #[test]
    fn recusa_versao_de_um_aplicativo_mais_novo() {
        assert_eq!(campo_recusado(|c| c.versao = VERSAO_CONFIGURACAO + 1), "versao");
    }

    #[test]
    fn aponta_o_item_recusado_dentro_das_listas() {
        let servidor = servidor_ssh::testes::servidor();
        let ruim = ServidorSsh { id: "srv-2".into(), host: "-x".into(), ..servidor.clone() };
        let campo = campo_recusado(|c| c.servidores = vec![servidor, ruim]);
        assert_eq!(campo, "servidores.1.host");

        let sem_nome = Tema { nome: String::new(), ..tema::testes::tema() };
        assert_eq!(campo_recusado(|c| c.temas = vec![sem_nome]), "temas.0.nome");
    }

    #[test]
    fn recusa_identificador_repetido() {
        let servidor = servidor_ssh::testes::servidor();
        let campo = campo_recusado(|c| c.servidores = vec![servidor.clone(), servidor]);
        assert_eq!(campo, "servidores.1.id");
        let tema = tema::testes::tema();
        assert_eq!(campo_recusado(|c| c.temas = vec![tema.clone(), tema]), "temas.1.id");
    }

    #[test]
    fn recusa_listas_e_atalhos_acima_do_limite() {
        let muitos = |c: &mut Configuracoes| {
            c.atalhos = (0..=MAXIMO_ATALHOS).map(|i| (format!("acao{i}"), "F1".into())).collect();
        };
        assert_eq!(campo_recusado(muitos), "atalhos");
        let longo = |c: &mut Configuracoes| {
            c.atalhos.insert("copiar".into(), "x".repeat(41));
        };
        assert_eq!(campo_recusado(longo), "atalhos.copiar");
    }

    #[test]
    fn aceita_atalho_desligado() {
        let mut configuracoes = Configuracoes::default();
        configuracoes.atalhos.insert("copiar".into(), String::new());
        assert_eq!(configuracoes.validar(), Ok(()));
    }
}
