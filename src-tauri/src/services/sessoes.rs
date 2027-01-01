//! Sessões abertas: cada uma é um shell ligado a um painel da tela.
//!
//! Cada sessão usa quatro threads: uma lê a saída, uma a entrega à tela em lotes, uma escreve a
//! entrada (para que um shell ocupado não trave a janela) e uma espera o processo terminar.

use std::collections::{HashMap, HashSet};
use std::io::{ErrorKind, Read, Write};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::{Duration, Instant};

use crate::domain::comando::ComandoShell;
use crate::domain::controle_fluxo::{ControleFluxo, Vaga};
use crate::domain::erros::ErroAplicacao;
use crate::shared::travar;

use super::terminal::{
    AbridorTerminal, ControleTerminal, Encerrador, Processo, SaidaSessao, Tamanho,
};

/// Maior texto aceito de uma vez. A tela divide colagens grandes em partes menores.
pub const MAXIMO_ENTRADA: usize = 1024 * 1024;
const TAMANHO_LEITURA: usize = 32 * 1024;
/// Menor tempo entre duas mensagens para a tela. O `ConPTY` entrega a saída em pedaços de poucas
/// dezenas de bytes; uma mensagem para cada um deixa a tela várias vezes mais lenta.
const INTERVALO_ENVIO: Duration = Duration::from_millis(8);
const LOTE_MAXIMO: usize = 64 * 1024;
/// Leituras que esperam a entrega. Cheia, a fila segura a leitura, e o shell espera.
const LEITURAS_NA_FILA: usize = 128;
/// Um programa em segundo plano pode manter o terminal aberto depois do shell sair (no Linux).
const ESPERA_SAIDA_FINAL: Duration = Duration::from_secs(3);
const CODIGO_DESCONHECIDO: u32 = 1;

pub struct PedidoSessao {
    pub nome_perfil: String,
    pub comando: ComandoShell,
    pub tamanho: Tamanho,
    pub janela: String,
}

struct Sessao {
    janela: String,
    fluxo: ControleFluxo,
    entrada: mpsc::Sender<Vec<u8>>,
    controle: Mutex<Option<Box<dyn ControleTerminal>>>,
    encerrador: Mutex<Box<dyn Encerrador>>,
}

#[derive(Default)]
struct Registro {
    abertas: HashMap<u32, Arc<Sessao>>,
    /// O rótulo de uma janela nunca se repete, então uma janela fechada não volta.
    janelas_fechadas: HashSet<String>,
}

pub struct GerenciadorSessoes {
    abridor: Box<dyn AbridorTerminal>,
    registro: Arc<Mutex<Registro>>,
    proximo_id: AtomicU32,
}

impl GerenciadorSessoes {
    pub fn novo(abridor: Box<dyn AbridorTerminal>) -> Self {
        Self { abridor, registro: Arc::default(), proximo_id: AtomicU32::new(1) }
    }

    /// Abre o shell e começa a entregar a saída.
    ///
    /// # Errors
    /// `ErroAplicacao::AbrirTerminal` quando o sistema recusa ou a janela fechou nesse meio-tempo.
    pub fn abrir(
        &self,
        pedido: PedidoSessao,
        saida: Arc<dyn SaidaSessao>,
    ) -> Result<u32, ErroAplicacao> {
        let PedidoSessao { nome_perfil, comando, tamanho, janela } = pedido;
        let falha = |causa| ErroAplicacao::AbrirTerminal { perfil: nome_perfil.clone(), causa };
        let terminal = self.abridor.abrir(&comando, tamanho).map_err(falha)?;

        let (entrada, fila) = mpsc::channel();
        let sessao = Arc::new(Sessao {
            janela,
            fluxo: ControleFluxo::default(),
            entrada,
            controle: Mutex::new(Some(terminal.controle)),
            encerrador: Mutex::new(terminal.encerrador),
        });
        let id = self.proximo_id.fetch_add(1, Ordering::Relaxed);
        let janela_fechou = self.registrar(id, &sessao);

        let registro = Arc::clone(&self.registro);
        let vigia = Vigia { id, sessao, saida, registro, inicio: Instant::now() };
        let canos = (terminal.leitor, terminal.escritor);
        vigia.iniciar(canos, fila, terminal.processo).map_err(|erro| {
            self.encerrar(id);
            falha(erro.into())
        })?;
        if janela_fechou {
            self.encerrar(id);
            return Err(falha("a janela fechou durante a abertura".into()));
        }
        Ok(id)
    }

    /// Devolve `true` se a janela já fechou. A pergunta e o registro usam a mesma trava: a sessão
    /// ou aparece para `encerrar_da_janela`, ou é encerrada por quem a abriu.
    fn registrar(&self, id: u32, sessao: &Arc<Sessao>) -> bool {
        let mut registro = travar(&self.registro);
        registro.abertas.insert(id, Arc::clone(sessao));
        registro.janelas_fechadas.contains(&sessao.janela)
    }

    /// Coloca o texto na fila do shell, na ordem das chamadas.
    ///
    /// # Errors
    /// `EntradaGrandeDemais`, `SessaoNaoEncontrada` ou `ComunicacaoComShell`.
    pub fn escrever(&self, id: u32, texto: &str) -> Result<(), ErroAplicacao> {
        if texto.len() > MAXIMO_ENTRADA {
            return Err(ErroAplicacao::EntradaGrandeDemais);
        }
        let sessao = self.localizar(id)?;
        let enviado = sessao.entrada.send(texto.as_bytes().to_vec());
        enviado.map_err(|erro| ErroAplicacao::ComunicacaoComShell(erro.into()))
    }

    /// # Errors
    /// `SessaoNaoEncontrada` ou `ComunicacaoComShell`.
    pub fn redimensionar(&self, id: u32, tamanho: Tamanho) -> Result<(), ErroAplicacao> {
        let sessao = self.localizar(id)?;
        match travar(&sessao.controle).as_ref() {
            Some(controle) => {
                controle.redimensionar(tamanho).map_err(ErroAplicacao::ComunicacaoComShell)
            }
            None => Err(ErroAplicacao::SessaoNaoEncontrada(id)),
        }
    }

    /// A tela desenhou `bytes`; libera a leitura se ela estava pausada.
    pub fn confirmar(&self, id: u32, bytes: usize) {
        // A confirmação pode chegar depois do fim da sessão; nesse caso não há o que liberar.
        if let Ok(sessao) = self.localizar(id) {
            sessao.fluxo.confirmar(bytes);
        }
    }

    /// Encerra o shell. Encerrar de novo não faz nada.
    pub fn encerrar(&self, id: u32) {
        let removida = travar(&self.registro).abertas.remove(&id);
        if let Some(sessao) = removida {
            sessao.encerrar(id);
        }
    }

    /// Encerra tudo o que a janela abriu, e o que ela ainda estiver abrindo.
    pub fn encerrar_da_janela(&self, janela: &str) {
        for id in self.fechar_janela(janela) {
            self.encerrar(id);
        }
    }

    fn fechar_janela(&self, janela: &str) -> Vec<u32> {
        let mut registro = travar(&self.registro);
        registro.janelas_fechadas.insert(janela.to_owned());
        let dela = registro.abertas.iter().filter(|(_, sessao)| sessao.janela == janela);
        dela.map(|(id, _)| *id).collect()
    }

    #[cfg(test)]
    fn quantidade(&self) -> usize {
        travar(&self.registro).abertas.len()
    }

    fn localizar(&self, id: u32) -> Result<Arc<Sessao>, ErroAplicacao> {
        let sessao = travar(&self.registro).abertas.get(&id).cloned();
        sessao.ok_or(ErroAplicacao::SessaoNaoEncontrada(id))
    }
}

impl Sessao {
    fn encerrar(&self, id: u32) {
        self.fluxo.cancelar();
        if let Err(causa) = travar(&self.encerrador).encerrar() {
            log::warn!("sessao={id} o processo não aceitou o encerramento: {causa}");
        }
        self.fechar_terminal();
    }

    /// Descarta o lado do aplicativo no terminal, o que avisa o que ainda estiver rodando nele.
    fn fechar_terminal(&self) {
        let controle = travar(&self.controle).take();
        drop(controle);
    }
}

/// Acompanha uma sessão do início ao fim.
struct Vigia {
    id: u32,
    sessao: Arc<Sessao>,
    saida: Arc<dyn SaidaSessao>,
    registro: Arc<Mutex<Registro>>,
    inicio: Instant,
}

type Canos = (Box<dyn Read + Send>, Box<dyn Write + Send>);

impl Vigia {
    fn iniciar(
        self,
        (leitor, escritor): Canos,
        fila: mpsc::Receiver<Vec<u8>>,
        processo: Box<dyn Processo>,
    ) -> std::io::Result<()> {
        let id = self.id;
        let (sessao, saida) = (Arc::clone(&self.sessao), Arc::clone(&self.saida));
        let (trechos, lidos) = mpsc::sync_channel(LEITURAS_NA_FILA);
        let (avisar_fim, fim_leitura) = mpsc::channel();
        em_thread(format!("leitura-{id}"), move || ler_saida(leitor, &trechos))?;
        em_thread(format!("entrega-{id}"), move || {
            entregar_em_lotes(&lidos, &sessao.fluxo, saida.as_ref());
            // Sem ninguém esperando, a sessão já foi dada como encerrada.
            let _ = avisar_fim.send(());
        })?;
        em_thread(format!("escrita-{id}"), move || repassar_entrada(id, escritor, &fila))?;
        em_thread(format!("vigia-{id}"), move || self.esperar_fim(processo, &fim_leitura))
    }

    fn esperar_fim(self, mut processo: Box<dyn Processo>, fim_leitura: &mpsc::Receiver<()>) {
        let codigo = processo.aguardar().unwrap_or_else(|causa| {
            log::error!("sessao={} sem código de saída: {causa}", self.id);
            CODIGO_DESCONHECIDO
        });
        self.sessao.fechar_terminal();
        if fim_leitura.recv_timeout(ESPERA_SAIDA_FINAL).is_err() {
            log::info!("sessao={} outro programa ainda usa o terminal", self.id);
        }
        self.sessao.fluxo.cancelar();
        travar(&self.registro).abertas.remove(&self.id);
        let segundos = self.inicio.elapsed().as_secs();
        log::info!("sessao={} encerrada codigo={codigo} duracao={segundos}s", self.id);
        self.saida.encerrada(codigo);
    }
}

fn em_thread(nome: String, tarefa: impl FnOnce() + Send + 'static) -> std::io::Result<()> {
    thread::Builder::new().name(nome).spawn(tarefa).map(drop)
}

fn ler_saida(mut leitor: Box<dyn Read + Send>, trechos: &mpsc::SyncSender<Vec<u8>>) {
    let mut trecho = vec![0; TAMANHO_LEITURA];
    loop {
        let lidos = match leitor.read(&mut trecho) {
            Ok(0) => return,
            Ok(lidos) => lidos,
            Err(erro) if erro.kind() == ErrorKind::Interrupted => continue,
            Err(erro) => {
                // O Linux sinaliza com erro, e não com fim de arquivo, que o shell saiu.
                log::debug!("fim da leitura do terminal: {erro}");
                return;
            }
        };
        if trechos.send(trecho[..lidos].to_vec()).is_err() {
            return;
        }
    }
}

/// Com a tela fechada, continua esvaziando a fila: um shell com a saída parada não encerra.
fn entregar_em_lotes(
    trechos: &mpsc::Receiver<Vec<u8>>,
    fluxo: &ControleFluxo,
    tela: &dyn SaidaSessao,
) {
    let mut proximo_envio = Instant::now();
    while let Ok(mut lote) = trechos.recv() {
        completar_lote(&mut lote, trechos, proximo_envio);
        if fluxo.aguardar_vaga() == Vaga::Enviar {
            fluxo.registrar_envio(lote.len());
            if tela.dados(&lote).is_err() {
                fluxo.cancelar();
            }
        }
        proximo_envio = Instant::now() + INTERVALO_ENVIO;
    }
}

/// Junta o que chegar até a hora do envio. Depois de uma pausa na saída, a hora já passou e o lote
/// segue na mesma hora: a resposta a uma tecla não espera.
fn completar_lote(lote: &mut Vec<u8>, trechos: &mpsc::Receiver<Vec<u8>>, envio: Instant) {
    while lote.len() + TAMANHO_LEITURA <= LOTE_MAXIMO {
        let espera = envio.saturating_duration_since(Instant::now());
        let Ok(trecho) = trechos.recv_timeout(espera) else { return };
        lote.extend_from_slice(&trecho);
    }
}

fn repassar_entrada(id: u32, mut escritor: Box<dyn Write + Send>, fila: &mpsc::Receiver<Vec<u8>>) {
    for bytes in fila {
        if let Err(erro) = escritor.write_all(&bytes).and_then(|()| escritor.flush()) {
            log::debug!("sessao={id} o shell não recebe mais entrada: {erro}");
            return;
        }
    }
}

#[cfg(test)]
mod testes {
    use std::io::{PipeWriter, pipe};
    use std::path::PathBuf;

    use super::*;
    use crate::domain::controle_fluxo::LIMITE_PAUSA;
    use crate::domain::erros::Causa;
    use crate::services::terminal::{TelaFechada, TerminalAberto};

    const ESPERA_MAXIMA: Duration = Duration::from_secs(5);

    /// Terminal falso: o teste faz o papel do shell por canos em memória.
    #[derive(Clone, Default)]
    struct TerminalFalso(Arc<Mutex<Vec<ShellFalso>>>);

    struct ShellFalso {
        saida: Arc<Mutex<Option<PipeWriter>>>,
        digitado: mpsc::Receiver<Vec<u8>>,
        fim: mpsc::Sender<u32>,
        tamanhos: Arc<Mutex<Vec<Tamanho>>>,
    }

    struct EscritorFalso(mpsc::Sender<Vec<u8>>);
    impl Write for EscritorFalso {
        fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
            self.0.send(bytes.to_vec()).map_err(|_| ErrorKind::BrokenPipe)?;
            Ok(bytes.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    struct ControleFalso {
        saida: Arc<Mutex<Option<PipeWriter>>>,
        tamanhos: Arc<Mutex<Vec<Tamanho>>>,
    }
    impl ControleTerminal for ControleFalso {
        fn redimensionar(&self, tamanho: Tamanho) -> Result<(), Causa> {
            travar(&self.tamanhos).push(tamanho);
            Ok(())
        }
    }
    impl Drop for ControleFalso {
        fn drop(&mut self) {
            travar(&self.saida).take();
        }
    }

    struct ProcessoFalso(mpsc::Receiver<u32>);
    impl Processo for ProcessoFalso {
        fn aguardar(&mut self) -> Result<u32, Causa> {
            Ok(self.0.recv()?)
        }
    }

    struct EncerradorFalso(mpsc::Sender<u32>);
    impl Encerrador for EncerradorFalso {
        fn encerrar(&mut self) -> Result<(), Causa> {
            Ok(self.0.send(137)?)
        }
    }

    impl AbridorTerminal for TerminalFalso {
        fn abrir(&self, _: &ComandoShell, _: Tamanho) -> Result<TerminalAberto, Causa> {
            let (leitor, escritor) = pipe()?;
            let saida = Arc::new(Mutex::new(Some(escritor)));
            let tamanhos = Arc::default();
            let (digitar, digitado) = mpsc::channel();
            let (fim, processo) = mpsc::channel();
            let encerrador = EncerradorFalso(fim.clone());
            let controle =
                ControleFalso { saida: Arc::clone(&saida), tamanhos: Arc::clone(&tamanhos) };
            travar(&self.0).push(ShellFalso { saida, digitado, fim, tamanhos });
            Ok(TerminalAberto {
                leitor: Box::new(leitor),
                escritor: Box::new(EscritorFalso(digitar)),
                controle: Box::new(controle),
                processo: Box::new(ProcessoFalso(processo)),
                encerrador: Box::new(encerrador),
            })
        }
    }

    impl ShellFalso {
        fn escrever_na_tela(&self, bytes: &[u8]) {
            travar(&self.saida).as_mut().unwrap().write_all(bytes).unwrap();
        }
    }

    #[derive(Default)]
    struct TelaFalsa {
        recebido: Mutex<Vec<u8>>,
        mensagens: AtomicU32,
        codigo: Mutex<Option<u32>>,
    }
    impl SaidaSessao for TelaFalsa {
        fn dados(&self, bytes: &[u8]) -> Result<(), TelaFechada> {
            travar(&self.recebido).extend_from_slice(bytes);
            self.mensagens.fetch_add(1, Ordering::Relaxed);
            Ok(())
        }
        fn encerrada(&self, codigo: u32) {
            *travar(&self.codigo) = Some(codigo);
        }
    }

    struct Cenario {
        sessoes: GerenciadorSessoes,
        terminal: TerminalFalso,
    }

    impl Cenario {
        fn novo() -> Self {
            let terminal = TerminalFalso::default();
            Self { sessoes: GerenciadorSessoes::novo(Box::new(terminal.clone())), terminal }
        }

        fn abrir(&self, janela: &str) -> (u32, ShellFalso, Arc<TelaFalsa>) {
            let tela = Arc::new(TelaFalsa::default());
            let saida: Arc<dyn SaidaSessao> = tela.clone();
            let id = self.sessoes.abrir(pedido(janela), saida).unwrap();
            (id, travar(&self.terminal.0).pop().unwrap(), tela)
        }
    }

    fn pedido(janela: &str) -> PedidoSessao {
        PedidoSessao {
            nome_perfil: "Bash".into(),
            comando: ComandoShell {
                programa: PathBuf::from("bash"),
                argumentos: vec![],
                ambiente: vec![],
                pasta: PathBuf::from("/"),
            },
            tamanho: Tamanho { colunas: 80, linhas: 24 },
            janela: janela.into(),
        }
    }

    fn esperar(descricao: &str, condicao: impl Fn() -> bool) {
        let inicio = Instant::now();
        while !condicao() {
            assert!(inicio.elapsed() < ESPERA_MAXIMA, "não aconteceu: {descricao}");
            thread::sleep(Duration::from_millis(2));
        }
    }

    #[test]
    fn entrega_a_saida_inteira_antes_de_avisar_o_fim() {
        let cenario = Cenario::novo();
        let (_, shell, tela) = cenario.abrir("janela-1");
        shell.escrever_na_tela(b"ola ");
        shell.escrever_na_tela("mundo ㉿".as_bytes());
        shell.fim.send(3).unwrap();

        esperar("fim da sessão", || travar(&tela.codigo).is_some());
        assert_eq!(*travar(&tela.codigo), Some(3));
        assert_eq!(*travar(&tela.recebido), "ola mundo ㉿".as_bytes());
        esperar("sessão sair da lista", || cenario.sessoes.quantidade() == 0);
    }

    #[test]
    fn junta_uma_saida_picada_em_poucas_mensagens() {
        const PEDACOS: usize = 300;
        let cenario = Cenario::novo();
        let (_, shell, tela) = cenario.abrir("janela-1");
        let inicio = Instant::now();
        for _ in 0..PEDACOS {
            shell.escrever_na_tela(b"linha\n");
            thread::sleep(Duration::from_micros(200));
        }
        esperar("chegar tudo", || travar(&tela.recebido).len() == PEDACOS * 6);

        let cabem = inicio.elapsed().as_millis() / INTERVALO_ENVIO.as_millis() + 2;
        let mensagens = u128::from(tela.mensagens.load(Ordering::Relaxed));
        assert!(mensagens <= cabem, "{mensagens} mensagens, o esperado era até {cabem}");
        assert_eq!(*travar(&tela.recebido), b"linha\n".repeat(PEDACOS));
    }

    #[test]
    fn entrega_a_digitacao_na_ordem() {
        let cenario = Cenario::novo();
        let (id, shell, _) = cenario.abrir("janela-1");
        for tecla in ["l", "s", "\r"] {
            cenario.sessoes.escrever(id, tecla).unwrap();
        }
        let digitado: Vec<u8> =
            (0..3).flat_map(|_| shell.digitado.recv_timeout(ESPERA_MAXIMA).unwrap()).collect();
        assert_eq!(digitado, b"ls\r");
    }

    #[test]
    fn repassa_o_novo_tamanho() {
        let cenario = Cenario::novo();
        let (id, shell, _) = cenario.abrir("janela-1");
        let tamanho = Tamanho { colunas: 120, linhas: 40 };
        cenario.sessoes.redimensionar(id, tamanho).unwrap();
        assert_eq!(*travar(&shell.tamanhos), [tamanho]);
    }

    #[test]
    fn para_de_ler_ate_a_tela_confirmar() {
        let cenario = Cenario::novo();
        let (id, shell, tela) = cenario.abrir("janela-1");
        let total = LIMITE_PAUSA * 2;
        let escrita = thread::spawn(move || {
            shell.escrever_na_tela(&vec![b'y'; total]);
            shell
        });

        let recebido = || travar(&tela.recebido).len();
        esperar("atingir o limite", || recebido() >= LIMITE_PAUSA);
        thread::sleep(Duration::from_millis(50));
        let parado_em = recebido();
        assert!(parado_em < LIMITE_PAUSA + LOTE_MAXIMO, "leu {parado_em} sem confirmação");

        cenario.sessoes.confirmar(id, parado_em);
        esperar("receber o resto", || recebido() == total);
        drop(escrita.join().unwrap());
    }

    #[test]
    fn encerrar_mata_o_processo_mesmo_com_a_leitura_pausada() {
        let cenario = Cenario::novo();
        let (id, shell, tela) = cenario.abrir("janela-1");
        shell.escrever_na_tela(&vec![b'y'; 1024]);
        cenario.sessoes.encerrar(id);
        esperar("processo encerrado", || *travar(&tela.codigo) == Some(137));
        assert_eq!(cenario.sessoes.quantidade(), 0);
        cenario.sessoes.encerrar(id);
    }

    #[test]
    fn shell_que_abre_depois_de_a_janela_fechar_nao_fica_orfao() {
        let cenario = Cenario::novo();
        cenario.sessoes.encerrar_da_janela("janela-1");
        let tela = Arc::new(TelaFalsa::default());
        let saida: Arc<dyn SaidaSessao> = tela.clone();
        assert!(cenario.sessoes.abrir(pedido("janela-1"), saida).is_err());
        esperar("processo encerrado", || *travar(&tela.codigo) == Some(137));
        assert_eq!(cenario.sessoes.quantidade(), 0);
        cenario.abrir("janela-2");
        assert_eq!(cenario.sessoes.quantidade(), 1);
    }

    #[test]
    fn fechar_a_janela_encerra_so_as_sessoes_dela() {
        let cenario = Cenario::novo();
        let (_, _a, tela_a) = cenario.abrir("janela-1");
        let (_, _b, tela_b) = cenario.abrir("janela-1");
        let (_, _c, tela_c) = cenario.abrir("janela-2");
        cenario.sessoes.encerrar_da_janela("janela-1");
        esperar("as duas encerrarem", || {
            travar(&tela_a.codigo).is_some() && travar(&tela_b.codigo).is_some()
        });
        assert_eq!(*travar(&tela_c.codigo), None);
        assert_eq!(cenario.sessoes.quantidade(), 1);
    }

    #[test]
    fn recusa_sessao_desconhecida() {
        let sessoes = Cenario::novo().sessoes;
        let tamanho = Tamanho { colunas: 1, linhas: 1 };
        assert!(matches!(sessoes.escrever(9, "a"), Err(ErroAplicacao::SessaoNaoEncontrada(9))));
        assert!(matches!(
            sessoes.redimensionar(9, tamanho),
            Err(ErroAplicacao::SessaoNaoEncontrada(9))
        ));
        sessoes.confirmar(9, 1);
    }

    #[test]
    fn recusa_entrada_grande_demais() {
        let cenario = Cenario::novo();
        let (id, _shell, _) = cenario.abrir("janela-1");
        let enorme = "a".repeat(MAXIMO_ENTRADA + 1);
        let resultado = cenario.sessoes.escrever(id, &enorme);
        assert!(matches!(resultado, Err(ErroAplicacao::EntradaGrandeDemais)));
    }

    #[test]
    fn explica_qual_perfil_nao_abriu() {
        struct SempreFalha;
        impl AbridorTerminal for SempreFalha {
            fn abrir(&self, _: &ComandoShell, _: Tamanho) -> Result<TerminalAberto, Causa> {
                Err("programa inexistente".into())
            }
        }
        let sessoes = GerenciadorSessoes::novo(Box::new(SempreFalha));
        let erro = sessoes.abrir(pedido("janela-1"), Arc::new(TelaFalsa::default())).unwrap_err();
        assert_eq!(erro.to_string(), "Não foi possível abrir \"Bash\".");
        assert_eq!(sessoes.quantidade(), 0);
    }
}
