//! Adaptadores para o sistema: arquivo, terminal e shells instalados.

pub mod arquivo_configuracoes;
pub mod shells;
pub mod terminal_sistema;
#[cfg(windows)]
pub mod windows;
