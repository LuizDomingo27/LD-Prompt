# ADR 0003: chamadas diretas ao Windows em um módulo só

**Data:** 2027-01-01 · **Situação:** aceita

## Contexto

Para substituir a janela do PowerShell, o aplicativo precisa saber se é administrador, abrir outra janela como administrador e religar o `Ctrl+C`, que pode vir desligado de quem o abriu. O Windows só oferece isso em C, e o projeto proibia `unsafe`.

## Decisão

- `src-tauri/src/infrastructure/windows.rs` é o único arquivo com `unsafe`, com três funções do `windows-sys`. Nos outros, o compilador continua recusando (`unsafe_code = "deny"`).
- O administrador tem processo, log e dados do WebView próprios. O plugin de instância única fica desligado nele: com o plugin, o pedido de uma janela de administrador seria atendido pela janela comum, sem os poderes.
- As teclas usam o `win32-input-mode`, que o próprio console do Windows pede ao terminal, e só nas combinações que a sequência comum confunde.

## Consequências

- Cada abertura como administrador é um processo. As janelas abertas a partir dela ficam nele.
- As duas janelas usam o mesmo arquivo de configuração. Se uma grava, a outra recusa gravar por cima e pede para abrir de novo.
- `LDPROMPT_PASTA` não chega à janela de administrador, porque o Windows a abre com o ambiente do usuário.
- A Microsoft [recomenda](https://learn.microsoft.com/microsoft-edge/webview2/concepts/security) não manter o WebView2 em processo de administrador. Aceitamos o risco porque os comandos do terminal precisam desses poderes, a janela não abre conteúdo externo e cada abertura é confirmada pelo usuário. Separar a tela do terminal em dois processos fica para quando houver motivo.
- Na janela de administrador, o WebView2 ignora variáveis de ambiente e o registro do usuário. Os testes da esteira abrem a porta de depuração pela política da máquina (`HKLM`).
