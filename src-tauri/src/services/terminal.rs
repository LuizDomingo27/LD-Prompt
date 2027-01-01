//! Contratos entre a sessão, o terminal do sistema e a tela.

use std::io::{Read, Write};

use serde::Deserialize;

use crate::domain::comando::ComandoShell;
use crate::domain::erros::Causa;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct Tamanho {
    pub colunas: u16,
    pub linhas: u16,
}

/// Abre um terminal do sistema com o comando dentro.
pub trait AbridorTerminal: Send + Sync {
    /// # Errors
    /// A causa técnica, quando o sistema não consegue criar o terminal ou o processo.
    fn abrir(&self, comando: &ComandoShell, tamanho: Tamanho) -> Result<TerminalAberto, Causa>;
}

pub struct TerminalAberto {
    pub leitor: Box<dyn Read + Send>,
    pub escritor: Box<dyn Write + Send>,
    pub controle: Box<dyn ControleTerminal>,
    pub processo: Box<dyn Processo>,
    pub encerrador: Box<dyn Encerrador>,
}

/// Lado do aplicativo no terminal. Descartar este valor fecha o terminal.
pub trait ControleTerminal: Send {
    /// # Errors
    /// A causa técnica, quando o terminal já fechou.
    fn redimensionar(&self, tamanho: Tamanho) -> Result<(), Causa>;
}

pub trait Processo: Send {
    /// Espera o processo terminar e devolve o código de saída.
    ///
    /// # Errors
    /// A causa técnica, quando o sistema não informa o fim do processo.
    fn aguardar(&mut self) -> Result<u32, Causa>;
}

pub trait Encerrador: Send {
    /// # Errors
    /// A causa técnica, quando o processo não pôde ser encerrado.
    fn encerrar(&mut self) -> Result<(), Causa>;
}

/// A tela não existe mais; não adianta enviar.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TelaFechada;

/// Destino do que o shell escreve.
pub trait SaidaSessao: Send + Sync {
    /// # Errors
    /// `TelaFechada` quando a janela já foi embora.
    fn dados(&self, bytes: &[u8]) -> Result<(), TelaFechada>;

    /// Última chamada da sessão, depois de toda a saída.
    fn encerrada(&self, codigo: u32);
}
