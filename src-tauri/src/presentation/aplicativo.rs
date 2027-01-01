//! Montagem do aplicativo: liga os serviços aos adaptadores e abre a primeira janela.

use std::env;
use std::error::Error;
use std::ffi::OsString;
use std::path::{self, Path, PathBuf};
use std::process::ExitCode;
use std::thread;

use tauri::{App, AppHandle, Manager, Window, WindowEvent};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};

use crate::infrastructure::arquivo_configuracoes::ArquivoConfiguracoes;
use crate::infrastructure::shells::ShellsDoSistema;
use crate::infrastructure::terminal_sistema::TerminalDoSistema;
use crate::services::configuracoes::ServicoConfiguracoes;
use crate::services::perfis::CatalogoPerfis;
use crate::services::sessoes::GerenciadorSessoes;

use super::partida::Partida;
use super::{comandos, janela};

/// Guarda os dados em outra pasta: uso portátil e testes, sem tocar na configuração do usuário.
const VARIAVEL_PASTA: &str = "LDPROMPT_PASTA";
const TAMANHO_MAXIMO_LOG: u128 = 1024 * 1024;
const FALHA_AO_INICIAR: i32 = 1;

/// Como este processo foi aberto, o que decide onde ficam os dados e com quem eles são divididos.
pub struct Ambiente {
    /// Pasta escolhida por `LDPROMPT_PASTA`, quando houver.
    pub pasta: Option<PathBuf>,
    pub administrador: bool,
}

impl Ambiente {
    fn atual() -> Self {
        #[cfg(windows)]
        let administrador = crate::infrastructure::windows::e_administrador();
        #[cfg(not(windows))]
        let administrador = false;
        Self { pasta: pasta_escolhida(env::var_os(VARIAVEL_PASTA)), administrador }
    }

    /// O administrador fica em um processo só dele: as janelas de um processo têm todas os mesmos
    /// poderes, e o pedido de uma acabaria atendido pela outra.
    fn divide_o_processo(&self) -> bool {
        self.pasta.is_none() && !self.administrador
    }

    /// Nome de um arquivo ou pasta que dois processos não podem usar ao mesmo tempo.
    pub fn nome_proprio(&self, nome: &str) -> String {
        if self.administrador { format!("{nome}-administrador") } else { nome.to_owned() }
    }
}

/// Roda o aplicativo até a última janela fechar.
pub fn executar() -> ExitCode {
    let ambiente = Ambiente::atual();
    let mut construtor = tauri::Builder::default();
    if ambiente.divide_o_processo() {
        // Abrir o programa de novo cria outra janela no mesmo processo, e assim só um deles grava
        // a configuração.
        construtor = construtor.plugin(tauri_plugin_single_instance::init(|app, args, atual| {
            // No Windows, criar a janela aqui, na thread principal, travaria o aplicativo.
            let app = app.clone();
            let partida = Partida::da_chamada(&args, Path::new(&atual));
            thread::spawn(move || abrir_janela_ou_registrar(&app, partida));
        }));
    }
    let resultado = construtor
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .manage(ambiente)
        .manage(janela::Partidas::default())
        .manage(GerenciadorSessoes::novo(Box::new(TerminalDoSistema)))
        .manage(CatalogoPerfis::novo(Box::new(ShellsDoSistema)))
        .setup(|app| {
            // Um erro devolvido daqui derrubaria o processo sem passar pelo log.
            if let Err(erro) = preparar(app) {
                log::error!("o aplicativo não pôde iniciar: {erro}");
                app.handle().exit(FALHA_AO_INICIAR);
            }
            Ok(())
        })
        .on_window_event(ao_mudar_janela)
        .invoke_handler(tauri::generate_handler![
            comandos::informacoes_sistema,
            comandos::carregar_configuracoes,
            comandos::salvar_configuracoes,
            comandos::listar_perfis,
            comandos::abrir_sessao,
            comandos::escrever_sessao,
            comandos::redimensionar_sessao,
            comandos::confirmar_leitura,
            comandos::encerrar_sessao,
            comandos::abrir_janela,
            comandos::abrir_janela_administrador,
            comandos::registrar_falha,
        ])
        .run(tauri::generate_context!());
    match resultado {
        Ok(()) => ExitCode::SUCCESS,
        Err(erro) => {
            log::error!("o aplicativo não pôde iniciar: {erro}");
            ExitCode::FAILURE
        }
    }
}

/// Um caminho relativo vale a partir da pasta de onde o programa foi aberto.
fn pasta_escolhida(valor: Option<OsString>) -> Option<PathBuf> {
    let pasta = PathBuf::from(valor.filter(|valor| !valor.is_empty())?);
    Some(path::absolute(&pasta).unwrap_or(pasta))
}

fn preparar(app: &App) -> Result<(), Box<dyn Error>> {
    let ambiente = app.state::<Ambiente>();
    let (configuracao, logs) = match &ambiente.pasta {
        Some(pasta) => (pasta.clone(), pasta.join("logs")),
        None => (app.path().app_config_dir()?, app.path().app_log_dir()?),
    };
    let destino =
        TargetKind::Folder { path: logs, file_name: Some(ambiente.nome_proprio("ld-prompt")) };
    app.handle().plugin(
        tauri_plugin_log::Builder::new()
            .level(log::LevelFilter::Info)
            .max_file_size(TAMANHO_MAXIMO_LOG)
            .rotation_strategy(RotationStrategy::KeepOne)
            .clear_targets()
            .target(Target::new(destino))
            .build(),
    )?;
    let arquivo = ArquivoConfiguracoes::na_pasta(configuracao);
    app.manage(ServicoConfiguracoes::novo(Box::new(arquivo)));
    #[cfg(windows)]
    if let Err(erro) = crate::infrastructure::windows::religar_ctrl_c() {
        log::warn!("o Ctrl+C pode não interromper programas: {erro}");
    }
    let argumentos: Vec<String> =
        env::args_os().map(|argumento| argumento.to_string_lossy().into_owned()).collect();
    // Sem acesso à pasta atual, a janela abre na do usuário.
    let partida = env::current_dir()
        .map_or_else(|_| Partida::default(), |atual| Partida::da_chamada(&argumentos, &atual));
    janela::abrir(app.handle(), partida)?;
    Ok(())
}

fn abrir_janela_ou_registrar(app: &AppHandle, partida: Partida) {
    if let Err(erro) = janela::abrir(app, partida) {
        log::error!("segunda abertura sem janela: {erro}");
    }
}

fn ao_mudar_janela(janela: &Window, evento: &WindowEvent) {
    if !matches!(evento, WindowEvent::Destroyed) {
        return;
    }
    let (app, rotulo) = (janela.app_handle().clone(), janela.label().to_owned());
    app.state::<janela::Partidas>().esquecer(&rotulo);
    // Fora da thread principal: o Windows pode demorar a fechar cada terminal.
    thread::spawn(move || app.state::<GerenciadorSessoes>().encerrar_da_janela(&rotulo));
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn pasta_relativa_vale_a_partir_de_onde_o_programa_foi_aberto() {
        let esperada = env::current_dir().unwrap().join("dados");
        assert_eq!(pasta_escolhida(Some("dados".into())), Some(esperada));
    }

    #[test]
    fn administrador_nao_divide_processo_nem_arquivos_com_a_janela_comum() {
        let comum = Ambiente { pasta: None, administrador: false };
        assert!(comum.divide_o_processo());
        assert_eq!(comum.nome_proprio("ld-prompt"), "ld-prompt");
        let administrador = Ambiente { pasta: None, administrador: true };
        assert!(!administrador.divide_o_processo());
        assert_eq!(administrador.nome_proprio("ld-prompt"), "ld-prompt-administrador");
    }

    #[test]
    fn quem_escolhe_a_pasta_tem_um_processo_proprio() {
        let portatil = Ambiente { pasta: Some("dados".into()), administrador: false };
        assert!(!portatil.divide_o_processo());
    }

    #[test]
    fn sem_valor_usa_a_pasta_do_usuario() {
        assert_eq!(pasta_escolhida(None), None);
        assert_eq!(pasta_escolhida(Some("".into())), None);
    }
}
