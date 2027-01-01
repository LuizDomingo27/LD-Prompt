//! O prompt de duas linhas do Kali, na sintaxe de cada shell.
//!
//! Cada texto também define o título da janela (`OSC 0`), como faz o Kali.

/// Comando que o PowerShell executa ao abrir, depois do `$PROFILE`. Só troca o prompt de fábrica: o
/// que o usuário definiu no perfil continua valendo. Não usa aspas duplas, para não depender das
/// regras de escape da linha de comando do Windows.
pub const POWERSHELL: &str = concat!(
    "if ((Get-Command prompt -ErrorAction Ignore).Definition -like '*PS $($executionContext.*')",
    " { function global:prompt {",
    " $e=[char]27;",
    " $local=$executionContext.SessionState.Path.CurrentLocation.Path;",
    // As barras no fim evitam que `C:\Users\ana2` vire `~2` para o usuário `ana`.
    " if (($local+'\\').StartsWith($HOME+'\\', 'OrdinalIgnoreCase'))",
    " { $local='~'+$local.Substring($HOME.Length) };",
    " $quem=[Environment]::UserName; $onde=[Environment]::MachineName.ToLower();",
    " $Host.UI.RawUI.WindowTitle=$quem+'@'+$onde+': '+$local;",
    " $e+'[32m┌──('+$e+'[1;34m'+$quem+'㉿'+$onde+$e+'[0;32m)-['+$e+'[0;1m'+$local+$e+'[0;32m]'",
    "+[char]10+'└─'+$e+'[1;34mPS>'+$e+'[0m '",
    " };",
    " if (Get-Command Set-PSReadLineOption -ErrorAction Ignore)",
    " { Set-PSReadLineOption -ExtraPromptLineCount 1 } }",
);

/// Valor de `PROMPT_COMMAND` do bash. Define o `PS1` depois do `.bashrc`, sem alterar o arquivo.
/// O ambiente virtual do Python aparece como no Kali.
pub const BASH: &str = concat!(
    r"PS1='\[\e]0;\u@\h: \w\a\]\[\e[32m\]┌──${VIRTUAL_ENV:+(${VIRTUAL_ENV##*/})─}",
    r"(\[\e[1;34m\]\u㉿\h\[\e[0;32m\])-[\[\e[0;1m\]\w\[\e[0;32m\]]",
    r"\n└─\[\e[1;34m\]\$\[\e[0m\] '",
);

/// Valor da variável `PROMPT` do CMD, onde `$E` é ESC, `$P` a pasta e `$_` a quebra de linha.
pub fn cmd(usuario: &str, maquina: &str) -> String {
    let quem = usuario.replace('$', "$$");
    let onde = maquina.replace('$', "$$");
    format!(
        "$E]0;{quem}@{onde}: $P$E\\$E[32m┌──($E[1;34m{quem}㉿{onde}$E[0;32m)-[$E[0;1m$P$E[0;32m]\
         $_└─$E[1;34m$G$E[0m "
    )
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn cmd_mostra_usuario_maquina_e_pasta_em_duas_linhas() {
        assert_eq!(
            cmd("ana", "estacao"),
            "$E]0;ana@estacao: $P$E\\$E[32m┌──($E[1;34mana㉿estacao$E[0;32m)-[$E[0;1m$P$E[0;32m]\
             $_└─$E[1;34m$G$E[0m "
        );
    }

    #[test]
    fn cmd_nao_interpreta_cifrao_do_nome_como_codigo() {
        assert!(cmd("svc$p", "m").contains("svc$$p㉿m"));
    }

    #[test]
    fn powershell_nao_tem_aspas_duplas_nem_quebra_de_linha() {
        assert!(!POWERSHELL.contains(['"', '\n']));
    }
}
