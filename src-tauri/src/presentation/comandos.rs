//! Comandos chamados pela tela. Só traduzem a chamada para os serviços.

use std::env;
use std::sync::Arc;

use serde::Serialize;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{Emitter, EventTarget, Manager, State, WebviewWindow};

use crate::domain::comando::{self, ContextoShell};
use crate::domain::configuracao::Configuracoes;
use crate::domain::erros::ErroAplicacao;
use crate::domain::perfil::{Perfil, ResumoPerfil};
#[cfg(windows)]
use crate::infrastructure::windows::abrir_como_administrador;
use crate::services::configuracoes::{Leitura, ServicoConfiguracoes};
use crate::services::perfis::CatalogoPerfis;
use crate::services::sessoes::{GerenciadorSessoes, PedidoSessao};
use crate::services::terminal::{SaidaSessao, Tamanho, TelaFechada};

use super::aplicativo::Ambiente;
use super::erro_api::ErroApi;
use super::janela::{self, Partidas};
use super::partida::Partida;

type Resposta<T> = Result<T, ErroApi>;

const EVENTO_CONFIGURACOES: &str = "configuracoes-alteradas";
const MAXIMO_FALHA_DA_TELA: usize = 2_000;

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct LeituraConfiguracoes {
    configuracoes: Configuracoes,
    aviso: Option<String>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct InformacoesSistema {
    versao: String,
    /// Número da compilação do Windows, que o xterm.js usa para se ajustar ao `ConPTY`.
    compilacao_windows: Option<u32>,
    /// A janela tem os poderes de administrador do Windows.
    administrador: bool,
    /// Algo que o usuário precisa saber sobre a abertura desta janela.
    aviso: Option<String>,
}

/// Última mensagem do canal de uma sessão. Antes dela, tudo o que passa são bytes do shell.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct FimSessao {
    codigo: u32,
}

struct SaidaNoCanal(Channel<InvokeResponseBody>);

impl SaidaSessao for SaidaNoCanal {
    fn dados(&self, bytes: &[u8]) -> Result<(), TelaFechada> {
        self.0.send(InvokeResponseBody::Raw(bytes.to_vec())).map_err(|_| TelaFechada)
    }

    fn encerrada(&self, codigo: u32) {
        let fim = serde_json::to_string(&FimSessao { codigo });
        let enviado = fim.map(|json| self.0.send(InvokeResponseBody::Json(json)));
        if !matches!(enviado, Ok(Ok(()))) {
            log::debug!("a janela fechou antes do fim da sessão");
        }
    }
}

#[tauri::command]
pub fn informacoes_sistema(janela: WebviewWindow) -> InformacoesSistema {
    #[cfg(windows)]
    let compilacao_windows = Some(windows_version::OsVersion::current().build);
    #[cfg(not(windows))]
    let compilacao_windows = None;
    InformacoesSistema {
        versao: janela.package_info().version.to_string(),
        compilacao_windows,
        administrador: janela.state::<Ambiente>().administrador,
        aviso: partida(&janela).aviso,
    }
}

#[tauri::command(async)]
pub fn carregar_configuracoes(servico: State<'_, ServicoConfiguracoes>) -> LeituraConfiguracoes {
    let Leitura { configuracoes, aviso } = servico.carregar();
    LeituraConfiguracoes { configuracoes, aviso }
}

#[tauri::command(async)]
pub fn salvar_configuracoes(
    janela: WebviewWindow,
    servico: State<'_, ServicoConfiguracoes>,
    configuracoes: Configuracoes,
) -> Resposta<()> {
    servico.salvar(configuracoes.clone())?;
    let outras = |alvo: &EventTarget| matches!(alvo, EventTarget::WebviewWindow { label } if label != janela.label());
    if let Err(erro) = janela.emit_filter(EVENTO_CONFIGURACOES, configuracoes, outras) {
        log::warn!("as outras janelas não receberam a configuração nova: {erro}");
    }
    Ok(())
}

#[tauri::command(async)]
pub fn listar_perfis(
    servico: State<'_, ServicoConfiguracoes>,
    catalogo: State<'_, CatalogoPerfis>,
) -> Vec<ResumoPerfil> {
    catalogo.listar(&servico.atual()).iter().map(Perfil::resumo).collect()
}

#[tauri::command(async)]
pub fn abrir_sessao(
    janela: WebviewWindow,
    perfil: String,
    tamanho: Tamanho,
    saida: Channel<InvokeResponseBody>,
) -> Resposta<u32> {
    let configuracoes = janela.state::<ServicoConfiguracoes>().atual();
    let perfil = janela.state::<CatalogoPerfis>().localizar(&perfil, &configuracoes)?;
    let contexto = contexto_do_shell(&janela, configuracoes.comportamento.prompt_kali);
    let pedido = PedidoSessao {
        comando: comando::montar(&perfil, &contexto),
        nome_perfil: perfil.nome,
        tamanho,
        janela: janela.label().to_owned(),
    };
    let sessoes = janela.state::<GerenciadorSessoes>();
    let id = sessoes.abrir(pedido, Arc::new(SaidaNoCanal(saida)))?;
    log::info!("sessao={id} perfil={} aberta", perfil.id);
    Ok(id)
}

#[tauri::command]
pub fn escrever_sessao(
    sessoes: State<'_, GerenciadorSessoes>,
    id: u32,
    texto: &str,
) -> Resposta<()> {
    Ok(sessoes.escrever(id, texto)?)
}

#[tauri::command]
pub fn redimensionar_sessao(
    sessoes: State<'_, GerenciadorSessoes>,
    id: u32,
    tamanho: Tamanho,
) -> Resposta<()> {
    Ok(sessoes.redimensionar(id, tamanho)?)
}

#[tauri::command]
pub fn confirmar_leitura(sessoes: State<'_, GerenciadorSessoes>, id: u32, bytes: usize) {
    sessoes.confirmar(id, bytes);
}

#[tauri::command(async)]
pub fn encerrar_sessao(sessoes: State<'_, GerenciadorSessoes>, id: u32) {
    sessoes.encerrar(id);
}

#[tauri::command(async)]
pub fn abrir_janela(janela: WebviewWindow) -> Resposta<()> {
    let partida = Partida { aviso: None, ..partida(&janela) };
    Ok(janela::abrir(janela.app_handle(), partida)?)
}

/// Abre outra janela, em outro processo, depois de o Windows pedir a confirmação.
#[cfg(windows)]
#[tauri::command(async)]
pub fn abrir_janela_administrador(janela: WebviewWindow) -> Resposta<()> {
    let pasta = partida(&janela).pasta;
    env::current_exe()
        .and_then(|programa| abrir_como_administrador(&programa, pasta.as_deref()))
        .map_err(|erro| ErroAplicacao::AbrirJanela(erro.into()).into())
}

/// No Linux, quem dá os poderes é o `sudo`, dentro do terminal.
#[cfg(not(windows))]
#[tauri::command(async)]
pub fn abrir_janela_administrador() -> Resposta<()> {
    Err(ErroAplicacao::AbrirJanela("só existe no Windows".into()).into())
}

/// Guarda no log uma falha inesperada da tela, para o suporte da equipe.
#[tauri::command]
pub fn registrar_falha(mensagem: &str) {
    let resumo: String = mensagem.chars().take(MAXIMO_FALHA_DA_TELA).collect();
    log::error!("falha na tela: {}", resumo.escape_debug());
}

fn partida(janela: &WebviewWindow) -> Partida {
    janela.state::<Partidas>().da_janela(janela.label())
}

fn contexto_do_shell(janela: &WebviewWindow, prompt_kali: bool) -> ContextoShell {
    let pasta_inicial = janela.path().home_dir().unwrap_or_else(|erro| {
        log::warn!("pasta do usuário não encontrada: {erro}");
        env::temp_dir()
    });
    let variavel = |nome: &str| env::var(nome).ok();
    ContextoShell {
        prompt_kali,
        usuario: variavel("USERNAME").unwrap_or_default(),
        maquina: variavel("COMPUTERNAME").unwrap_or_default().to_lowercase(),
        pasta_inicial,
        pasta_pedida: partida(janela).pasta,
        wslenv: variavel("WSLENV").filter(|valor| !valor.is_empty()),
    }
}
