//! Terminal de verdade: `ConPTY` no Windows e PTY no Linux.

use portable_pty::{Child, ChildKiller, CommandBuilder, MasterPty, PtySize, native_pty_system};

use crate::domain::comando::ComandoShell;
use crate::domain::erros::Causa;
use crate::services::terminal::{
    AbridorTerminal, ControleTerminal, Encerrador, Processo, Tamanho, TerminalAberto,
};

pub struct TerminalDoSistema;

impl AbridorTerminal for TerminalDoSistema {
    fn abrir(&self, comando: &ComandoShell, tamanho: Tamanho) -> Result<TerminalAberto, Causa> {
        let par = native_pty_system().openpty(tamanho.into())?;
        let leitor = par.master.try_clone_reader()?;
        let escritor = par.master.take_writer()?;
        let processo = par.slave.spawn_command(construir(comando))?;
        let encerrador = processo.clone_killer();
        Ok(TerminalAberto {
            leitor,
            escritor,
            controle: Box::new(Controle(par.master)),
            processo: Box::new(ProcessoDoSistema(processo)),
            encerrador: Box::new(EncerradorDoSistema(encerrador)),
        })
    }
}

fn construir(comando: &ComandoShell) -> CommandBuilder {
    let mut construtor = CommandBuilder::new(&comando.programa);
    construtor.args(&comando.argumentos);
    construtor.cwd(&comando.pasta);
    for (nome, valor) in &comando.ambiente {
        construtor.env(nome, valor);
    }
    construtor
}

impl From<Tamanho> for PtySize {
    fn from(tamanho: Tamanho) -> Self {
        // Zero linhas ou colunas acontece ao minimizar e faz o sistema recusar o terminal.
        Self {
            rows: tamanho.linhas.max(1),
            cols: tamanho.colunas.max(1),
            pixel_width: 0,
            pixel_height: 0,
        }
    }
}

struct Controle(Box<dyn MasterPty + Send>);

impl ControleTerminal for Controle {
    fn redimensionar(&self, tamanho: Tamanho) -> Result<(), Causa> {
        Ok(self.0.resize(tamanho.into())?)
    }
}

struct ProcessoDoSistema(Box<dyn Child + Send + Sync>);

impl Processo for ProcessoDoSistema {
    fn aguardar(&mut self) -> Result<u32, Causa> {
        Ok(self.0.wait()?.exit_code())
    }
}

struct EncerradorDoSistema(Box<dyn ChildKiller + Send + Sync>);

impl Encerrador for EncerradorDoSistema {
    fn encerrar(&mut self) -> Result<(), Causa> {
        let resultado = self.0.kill();
        // No Windows, o portable-pty 0.9 troca a resposta: devolve erro quando deu certo. Fechar o
        // terminal, logo depois, encerra o que ainda estiver rodando nele.
        if cfg!(windows) { Ok(()) } else { Ok(resultado?) }
    }
}
