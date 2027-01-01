//! LD-Prompt: o núcleo que abre shells e entrega a saída para a tela.

pub mod domain;
pub mod infrastructure;
mod presentation;
pub mod services;
mod shared;

pub use presentation::aplicativo::executar;
