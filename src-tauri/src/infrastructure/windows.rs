//! Chamadas diretas ao Windows: o único lugar do projeto com `unsafe`.
#![expect(unsafe_code, reason = "o Windows só oferece estas funções em C")]

use std::ffi::{OsStr, OsString};
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr;

use windows_sys::Win32::Foundation::ERROR_CANCELLED;
use windows_sys::Win32::System::Console::SetConsoleCtrlHandler;
use windows_sys::Win32::UI::Shell::{IsUserAnAdmin, ShellExecuteW};
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

/// O `ShellExecuteW` responde até 32 quando falha.
const MAIOR_RESPOSTA_DE_FALHA: isize = 32;

/// Diz se este processo roda com os poderes de administrador.
pub fn e_administrador() -> bool {
    // SAFETY: não recebe nada e só consulta o processo atual.
    unsafe { IsUserAnAdmin() != 0 }
}

/// Religa o `Ctrl+C`, que pode vir desligado de quem abriu o programa. Os shells herdam o estado, e
/// com ele desligado nenhum programa do terminal poderia ser interrompido.
///
/// # Errors
/// Quando o Windows recusa.
pub fn religar_ctrl_c() -> io::Result<()> {
    // SAFETY: sem função de tratamento, a chamada só muda o estado do processo atual.
    let mudou = unsafe { SetConsoleCtrlHandler(None, 0) };
    if mudou == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}

/// Abre o programa como administrador, na pasta indicada. O Windows pede a confirmação, e recusá-la
/// não é uma falha.
///
/// # Errors
/// Quando o programa não pode ser aberto.
pub fn abrir_como_administrador(programa: &Path, pasta: Option<&Path>) -> io::Result<()> {
    let verbo = texto_do_windows("runas".as_ref());
    let programa = texto_do_windows(programa.as_os_str());
    let argumentos = texto_do_windows(&pasta.map(argumento_da_pasta).unwrap_or_default());
    // SAFETY: os textos terminam em zero e vivem até o fim da chamada; os ponteiros nulos são os
    // que a documentação aceita.
    let resposta = unsafe {
        ShellExecuteW(
            ptr::null_mut(),
            verbo.as_ptr(),
            programa.as_ptr(),
            argumentos.as_ptr(),
            ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if resposta as isize > MAIOR_RESPOSTA_DE_FALHA {
        return Ok(());
    }
    ignorar_desistencia(io::Error::last_os_error())
}

/// Entre aspas, que um caminho do Windows não pode ter. O `\.` impede que a barra de `C:\` anule a
/// aspa do fim.
fn argumento_da_pasta(pasta: &Path) -> OsString {
    let mut argumento = OsString::from("\"");
    argumento.push(pasta);
    argumento.push("\\.\"");
    argumento
}

fn ignorar_desistencia(erro: io::Error) -> io::Result<()> {
    let desistiu = erro.raw_os_error() == Some(ERROR_CANCELLED.cast_signed());
    if desistiu { Ok(()) } else { Err(erro) }
}

fn texto_do_windows(texto: &OsStr) -> Vec<u16> {
    texto.encode_wide().chain([0]).collect()
}

#[cfg(test)]
mod testes {
    use std::env;
    use std::process::Command;

    use super::*;

    /// Nível de integridade alto, que só o administrador tem.
    const NIVEL_ALTO: &str = "S-1-16-12288";

    #[test]
    fn administrador_e_o_mesmo_que_o_windows_informa() {
        // Pelo caminho completo: o Git Bash tem outro `whoami`.
        let sistema = Path::new(&env::var_os("SystemRoot").unwrap()).join("System32");
        let resposta = Command::new(sistema.join("whoami.exe")).arg("/groups").output().unwrap();
        assert!(resposta.status.success());
        let grupos = String::from_utf8_lossy(&resposta.stdout);
        assert_eq!(e_administrador(), grupos.contains(NIVEL_ALTO));
    }

    #[test]
    fn desistir_da_confirmacao_nao_e_falha() {
        let desistencia = io::Error::from_raw_os_error(1223);
        assert!(ignorar_desistencia(desistencia).is_ok());
        let sem_arquivo = io::Error::from_raw_os_error(2);
        assert_eq!(ignorar_desistencia(sem_arquivo).unwrap_err().raw_os_error(), Some(2));
    }

    #[test]
    fn programa_inexistente_e_falha_antes_da_confirmacao() {
        assert!(abrir_como_administrador(Path::new("C:\\nao\\existe.exe"), None).is_err());
    }

    #[test]
    fn pasta_vai_entre_aspas_sem_a_barra_final_anular_a_aspa() {
        assert_eq!(argumento_da_pasta(Path::new("C:\\")), "\"C:\\\\.\"");
        assert_eq!(argumento_da_pasta(Path::new("D:\\a b")), "\"D:\\a b\\.\"");
    }
}
