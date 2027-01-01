# ADR 0001: Tauri, xterm.js e portable-pty

**Data:** 2027-01-01 · **Situação:** aceita

## Contexto

A equipe quer um terminal próprio para Windows e Linux, com visual livre. As opções eram Electron, C#/WPF e Tauri.

## Decisão

- **Tauri 2** para a janela e o instalador (escolha da equipe).
- **portable-pty** para abrir o terminal: ConPTY no Windows e PTY no Linux, com a mesma interface.
- **xterm.js** para desenhar o terminal: é o mesmo componente do VS Code.
- Tela em **TypeScript sem framework**: são poucos componentes, e o que mais muda na tela é desenhado pelo xterm.js.

## Consequências

- Instalador pequeno e pouca memória, pois usa o WebView do sistema.
- A equipe precisa do Rust instalado para compilar.
- No Linux o desenho depende do WebKitGTK; se a aceleração falhar, o terminal usa o modo sem GPU.
- AppImage fica de fora: ele altera variáveis de ambiente que vazariam para os shells abertos. No Linux, o pacote é `.deb`.
