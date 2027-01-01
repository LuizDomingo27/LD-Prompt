// Sem isto, o Windows abriria uma janela de console preta atrás do aplicativo.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() -> std::process::ExitCode {
    ld_prompt_lib::executar()
}
