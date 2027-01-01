//! Perfil: algo que o terminal sabe abrir.

use std::path::PathBuf;

use serde::Serialize;

use super::servidor_ssh::ServidorSsh;

/// De onde vem o perfil e o que é preciso para abri-lo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OrigemPerfil {
    PowerShell { programa: PathBuf },
    Cmd { programa: PathBuf },
    Wsl { programa: PathBuf, distribuicao: String },
    ShellPosix { programa: PathBuf },
    Ssh { programa: PathBuf, servidor: ServidorSsh },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Perfil {
    pub id: String,
    pub nome: String,
    pub origem: OrigemPerfil,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum TipoPerfil {
    Local,
    Wsl,
    Ssh,
}

/// Como o shell lê um caminho escrito na linha de comando.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum SintaxeShell {
    PowerShell,
    Cmd,
    Posix,
}

/// O que a tela recebe: nunca o caminho do programa nem os argumentos.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct ResumoPerfil {
    pub id: String,
    pub nome: String,
    pub tipo: TipoPerfil,
    pub sintaxe: SintaxeShell,
}

impl Perfil {
    pub fn de_servidor(servidor: &ServidorSsh, programa: PathBuf) -> Self {
        Self {
            id: format!("ssh:{}", servidor.id),
            nome: servidor.nome.clone(),
            origem: OrigemPerfil::Ssh { programa, servidor: servidor.clone() },
        }
    }

    pub fn resumo(&self) -> ResumoPerfil {
        let tipo = match self.origem {
            OrigemPerfil::Ssh { .. } => TipoPerfil::Ssh,
            OrigemPerfil::Wsl { .. } => TipoPerfil::Wsl,
            OrigemPerfil::PowerShell { .. }
            | OrigemPerfil::Cmd { .. }
            | OrigemPerfil::ShellPosix { .. } => TipoPerfil::Local,
        };
        let sintaxe = match self.origem {
            OrigemPerfil::PowerShell { .. } => SintaxeShell::PowerShell,
            OrigemPerfil::Cmd { .. } => SintaxeShell::Cmd,
            OrigemPerfil::Wsl { .. }
            | OrigemPerfil::ShellPosix { .. }
            | OrigemPerfil::Ssh { .. } => SintaxeShell::Posix,
        };
        ResumoPerfil { id: self.id.clone(), nome: self.nome.clone(), tipo, sintaxe }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_tela_sabe_de_onde_vem_o_perfil_e_como_ele_le_caminhos() {
        let resumo = |origem| {
            let perfil = Perfil { id: "p".into(), nome: "P".into(), origem };
            let ResumoPerfil { tipo, sintaxe, .. } = perfil.resumo();
            (tipo, sintaxe)
        };
        let programa = PathBuf::from("shell");
        assert_eq!(
            resumo(OrigemPerfil::PowerShell { programa: programa.clone() }),
            (TipoPerfil::Local, SintaxeShell::PowerShell)
        );
        assert_eq!(
            resumo(OrigemPerfil::Cmd { programa: programa.clone() }),
            (TipoPerfil::Local, SintaxeShell::Cmd)
        );
        assert_eq!(
            resumo(OrigemPerfil::Wsl { programa: programa.clone(), distribuicao: "kali".into() }),
            (TipoPerfil::Wsl, SintaxeShell::Posix)
        );
        assert_eq!(
            resumo(OrigemPerfil::ShellPosix { programa }),
            (TipoPerfil::Local, SintaxeShell::Posix)
        );
    }
}
