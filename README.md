# LD-Prompt

Terminal da equipe com a aparência do terminal do Kali Linux, para Windows e Linux. Abre
PowerShell, CMD, distribuições do WSL, o shell do Linux e servidores SSH, em abas e painéis
divididos, com temas, cores, fonte, transparência, cursor, prompt e atalhos ajustáveis.

![Janela do LD-Prompt com dois painéis](docs/imagens/ld-prompt.png)

## Instalar

O instalador sai de `npm run build`:

| Sistema        | Arquivo                                                                 |
| -------------- | ----------------------------------------------------------------------- |
| Windows 10/11  | `src-tauri/target/release/bundle/nsis/LD-Prompt_<versão>_x64-setup.exe` |
| Debian, Ubuntu | `src-tauri/target/release/bundle/deb/LD-Prompt_<versão>_amd64.deb`      |

No Windows, instala só para o usuário atual e não pede administrador. O arquivo não tem assinatura
digital, então o SmartScreen avisa na primeira execução.

O instalador também acrescenta **Abrir no LD-Prompt** ao botão direito das pastas no Explorer (no Windows
11, em "Mostrar mais opções") e deixa digitar `ld-prompt` na barra de endereços e no `Win+R`.

No Linux, o símbolo `㉿` do prompt vem do pacote `fonts-noto-cjk`, que o `.deb` já recomenda. Sem ele,
o lugar do símbolo fica vazio.

## Usar no lugar do PowerShell

O LD-Prompt é a janela; quem executa os comandos é o `powershell.exe` do Windows, com o seu `$PROFILE`, o
seu histórico e a mesma política de execução.

| Para                          | Faça                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Abrir em uma pasta            | **Abrir no LD-Prompt** no Explorer, `ld-prompt C:\projeto` no `Win+R`, ou `start ld-prompt C:\projeto` dentro de um shell |
| Abrir como administrador      | **Arquivo → Nova janela como administrador**; o título passa a dizer isso                                                 |
| Colar o caminho de um arquivo | Arraste o arquivo para o painel                                                                                           |
| Usar o seu próprio prompt     | Defina a função `prompt` no `$PROFILE`; ela vale mais que o prompt do Kali                                                |

O que continua com o Windows: scripts e tarefas que chamam `powershell.exe` direto, e a janela em que
abrem os `.bat` e programas de console clicados no Explorer. O Windows também não deixa arrastar um
arquivo do Explorer para uma janela de administrador nem abrir o programa só pelo nome (`start ld-prompt`)
a partir dela, e o CMD não abre em pasta de rede (`\\servidor\pasta`).

## Desenvolver

Pré-requisitos:

- Node.js 24 e Rust 1.95 ou mais novo (o CI usa 1.101.0);
- **Windows:** Visual Studio Build Tools com "Desenvolvimento para desktop com C++";
- **Linux:** `libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev build-essential`.

Instalar as dependências e abrir com recarga automática:

```powershell
npm ci
```

```powershell
npm run dev
```

## Testar

| Comando                                           | O que confere                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run teste`                                   | Regras e tela inteira, com um backend falso                                                          |
| `npm run teste:cobertura`                         | O mesmo, exigindo pelo menos 80% de cobertura                                                        |
| `npm run teste:rust`                              | Núcleo em Rust, com os shells de verdade da máquina                                                  |
| `npm run build:e2e` e `npm run teste:e2e`         | O aplicativo compilado, de ponta a ponta (só no Windows)                                             |
| `npm run build:maquina` e `npm run teste:maquina` | Instalador, segunda abertura e arquivo arrastado. Instala, desinstala e move o mouse (só no Windows) |
| `npm run lint`, `tipos`, `formato`                | Linter, tipos e formatação da tela                                                                   |
| `npm run lint:rust`                               | Formatação e linter do Rust                                                                          |

`cargo test` também gera `src/domain/contrato/`, os tipos que a tela compartilha com o Rust. Depois
de mudar uma estrutura no Rust, rode-o e versione o resultado.

## Configurar

Tudo se ajusta em **Editar → Preferências** (`Ctrl+,`) e fica em um arquivo só:

| Sistema | Configuração                                            | Log                                            |
| ------- | ------------------------------------------------------- | ---------------------------------------------- |
| Windows | `%APPDATA%\br.com.ldprompt.terminal\configuracoes.json` | `%LOCALAPPDATA%\br.com.ldprompt.terminal\logs` |
| Linux   | `~/.config/br.com.ldprompt.terminal/configuracoes.json` | `~/.local/share/br.com.ldprompt.terminal/logs` |

Para levar os ajustes a outra máquina, copie o `configuracoes.json`. Um arquivo inválido vira
`configuracoes.json.invalido`, e o aplicativo abre com o padrão.

Variável de ambiente opcional:

| Variável         | Efeito                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `LDPROMPT_PASTA` | Pasta onde guardar configuração, log e dados da janela, para usar de um pen drive. Não vale para a janela de administrador |

O prompt do Kali vale para Bash, PowerShell e CMD. No PowerShell, o que o `$PROFILE` definir é mantido.
Outros shells, como zsh e fish, ficam com o deles.

Senhas de SSH não são pedidas nem guardadas pelo aplicativo: quem pergunta é o `ssh` do sistema,
dentro do terminal.

## Atalhos principais

| Ação                               | Atalho                         |
| ---------------------------------- | ------------------------------ |
| Nova aba, nova janela              | `Ctrl+Shift+T`, `Ctrl+Shift+N` |
| Dividir lado a lado, em cima/baixo | `Ctrl+Shift+R`, `Ctrl+Shift+D` |
| Ir para outro painel               | `Alt` + setas                  |
| Fechar painel, fechar aba          | `Ctrl+Shift+E`, `Ctrl+Shift+W` |
| Copiar, colar                      | `Ctrl+Shift+C`, `Ctrl+Shift+V` |
| Buscar                             | `Ctrl+Shift+F`                 |
| Aumentar, diminuir fonte           | `Ctrl++`, `Ctrl+-`             |

## Estrutura

```
src/                      Tela (TypeScript)
├── domain/               Regras puras: painéis, atalhos, temas, colagem; contrato/ é gerado
├── services/             Sessão, fila de escrita e preferências; portas.ts define as interfaces
├── infrastructure/       Tauri e xterm.js
├── presentation/         Janela, menus, abas, painéis e preferências
└── estilos/
src-tauri/src/            Núcleo (Rust), nas mesmas camadas
├── domain/               Perfis, comandos, prompt do Kali, validação, controle de fluxo
├── services/             Sessões, perfis e configurações
├── infrastructure/       ConPTY/PTY, shells, arquivo de configuração e chamadas ao Windows
└── presentation/         Comandos expostos à tela, janelas e erros
src-tauri/windows/        O que o instalador registra no Windows
tests/                    unit, integration, e2e e maquina (os testes do Rust ficam junto do código)
docs/                     Especificação e decisões de arquitetura (adr/)
```

## Esteira do GitHub

Checagem, auditoria de dependências, CodeQL e Semgrep rodam **só na PR da `dev` para a `main`** ou à mão.
Os três últimos também rodam toda segunda-feira, e o Dependabot abre as atualizações na `dev`, com pelo
menos 7 dias de publicadas.

Kali Linux é marca da OffSec. Este projeto usa as cores abertas do tema e cita o nome só para
descrevê-las; o logotipo do dragão não aparece.
