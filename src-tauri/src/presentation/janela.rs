//! Criação das janelas do terminal.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

use crate::domain::erros::ErroAplicacao;
use crate::shared::travar;

use super::aplicativo::Ambiente;
use super::partida::Partida;

const TITULO: &str = "LD-Prompt";
const LARGURA_INICIAL: f64 = 920.0;
const ALTURA_INICIAL: f64 = 580.0;
const LARGURA_MINIMA: f64 = 360.0;
const ALTURA_MINIMA: f64 = 240.0;

static PROXIMA_JANELA: AtomicU32 = AtomicU32::new(1);

/// Como cada janela aberta começou, pelo rótulo dela.
#[derive(Default)]
pub struct Partidas(Mutex<HashMap<String, Partida>>);

impl Partidas {
    fn guardar(&self, rotulo: &str, partida: Partida) {
        travar(&self.0).insert(rotulo.to_owned(), partida);
    }

    pub fn da_janela(&self, rotulo: &str) -> Partida {
        travar(&self.0).get(rotulo).cloned().unwrap_or_default()
    }

    pub fn esquecer(&self, rotulo: &str) {
        travar(&self.0).remove(rotulo);
    }
}

/// Abre uma janela nova. No Windows não pode ser chamada por um comando síncrono, que travaria.
///
/// # Errors
/// `AbrirJanela` quando o sistema recusa.
pub fn abrir(app: &AppHandle, partida: Partida) -> Result<(), ErroAplicacao> {
    let rotulo = format!("janela-{}", PROXIMA_JANELA.fetch_add(1, Ordering::Relaxed));
    let partidas = app.state::<Partidas>();
    partidas.guardar(&rotulo, partida);
    let resultado = construir(app, &rotulo);
    if resultado.is_err() {
        partidas.esquecer(&rotulo);
    }
    resultado
}

fn construir(app: &AppHandle, rotulo: &str) -> Result<(), ErroAplicacao> {
    let mut construtor = WebviewWindowBuilder::new(app, rotulo, WebviewUrl::default())
        .title(TITULO)
        .inner_size(LARGURA_INICIAL, ALTURA_INICIAL)
        .min_inner_size(LARGURA_MINIMA, ALTURA_MINIMA)
        .decorations(false)
        .transparent(true)
        .shadow(true)
        // F5 e Ctrl+R recarregariam a página e derrubariam as sessões abertas.
        .browser_accelerator_keys(false)
        .general_autofill_enabled(false)
        .on_navigation(pagina_do_aplicativo)
        .on_new_window(|_, _| NewWindowResponse::Deny);
    if let Some(pasta) = pasta_do_webview(app)? {
        construtor = construtor.data_directory(pasta);
    }
    construtor.build().map_err(falha_ao_abrir)?;
    Ok(())
}

/// `None` deixa o Tauri escolher. O `WebView2` não abre a mesma pasta para uma janela comum e uma de
/// administrador.
fn pasta_do_webview(app: &AppHandle) -> Result<Option<PathBuf>, ErroAplicacao> {
    let ambiente = app.state::<Ambiente>();
    let raiz = match &ambiente.pasta {
        Some(pasta) => pasta.clone(),
        None if ambiente.administrador => {
            app.path().app_local_data_dir().map_err(falha_ao_abrir)?
        }
        None => return Ok(None),
    };
    Ok(Some(raiz.join(ambiente.nome_proprio("webview"))))
}

fn falha_ao_abrir(erro: tauri::Error) -> ErroAplicacao {
    ErroAplicacao::AbrirJanela(erro.into())
}

/// A janela tem acesso ao shell, então nunca pode sair das páginas do próprio aplicativo.
fn pagina_do_aplicativo(url: &Url) -> bool {
    let empacotado = match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    };
    let desenvolvimento = cfg!(debug_assertions) && url.host_str() == Some("127.0.0.1");
    empacotado || desenvolvimento
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn cada_janela_lembra_como_comecou_ate_fechar() {
        let partidas = Partidas::default();
        let na_pasta = Partida { pasta: Some("/projeto".into()), aviso: None };
        partidas.guardar("janela-1", na_pasta.clone());
        assert_eq!(partidas.da_janela("janela-1"), na_pasta);
        assert_eq!(partidas.da_janela("janela-2"), Partida::default());
        partidas.esquecer("janela-1");
        assert_eq!(partidas.da_janela("janela-1"), Partida::default());
    }

    #[test]
    fn so_navega_nas_paginas_do_aplicativo() {
        let permitida = |texto: &str| pagina_do_aplicativo(&Url::parse(texto).unwrap());
        assert!(permitida("tauri://localhost/index.html"));
        assert!(permitida("http://tauri.localhost/"));
        for proibida in [
            "https://exemplo.test/",
            "http://tauri.localhost.exemplo.test/",
            "file:///C:/Windows/win.ini",
            "data:text/html,oi",
            "javascript:alert(1)",
        ] {
            assert!(!permitida(proibida), "{proibida}");
        }
    }
}
