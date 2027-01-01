# Especificação do LD-Prompt

Terminal próprio da equipe, com a aparência do terminal do Kali Linux e customizável.
O dragão e a marca Kali pertencem à OffSec: o logotipo não aparece no aplicativo, e o nome Kali só
descreve os temas e o prompt.

## O que faz

| Caso de uso                       | Resultado                                                                                                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Substituir a janela do PowerShell | O PowerShell é o do Windows: perfil, histórico, teclas, `Ctrl+C` e código de saída funcionam como nela                                                                                                                          |
| Abrir em uma pasta                | **Abrir no LD-Prompt** no botão direito do Explorer, `ld-prompt` na barra de endereços ou `ld-prompt <pasta>` no `Win+R`. Abas, painéis e janelas criados dali começam na mesma pasta                                           |
| Abrir como administrador          | **Arquivo → Nova janela como administrador** (Windows). O título começa com `Administrador:`                                                                                                                                    |
| Arrastar arquivo                  | Cola o caminho no painel embaixo do mouse, com as aspas do shell e, no WSL, traduzido para `/mnt/…`                                                                                                                             |
| Abrir aba                         | Inicia o perfil padrão ou o escolhido: PowerShell, CMD, distribuição WSL, shell do Linux ou servidor SSH                                                                                                                        |
| Organizar abas                    | Renomear com dois cliques e confirmar antes de fechar várias sessões                                                                                                                                                            |
| Dividir painel                    | Lado a lado ou em cima/embaixo, com divisória arrastável                                                                                                                                                                        |
| Copiar, colar, buscar, zoom       | Pelo menu, pelo botão direito ou por atalho                                                                                                                                                                                     |
| Personalizar                      | Tema (Kali Dark, Kali Light, Dracula, Nord ou próprio), acompanhar o tema do sistema, fonte, altura da linha, transparência, cursor, histórico, copiar ao selecionar, barra de menus, tela cheia e atalhos, com efeito imediato |
| Prompt do Kali                    | Ligado por padrão no Bash, no PowerShell e no CMD; a troca vale para as próximas abas. Outros shells, como zsh e fish, ficam com o prompt deles                                                                                 |
| Cadastrar servidor SSH            | Nome, usuário, host, porta e chave. Usa o `ssh` do sistema                                                                                                                                                                      |

## Regras

1. A tela só conhece o **identificador** do perfil. Quem transforma identificador em comando é o Rust.
2. Senhas nunca são pedidas nem guardadas pelo aplicativo: quem pergunta é o `ssh`, dentro do terminal.
3. O prompt do Kali é aplicado ao iniciar o shell. Nenhum arquivo do usuário (`.bashrc`, `$PROFILE`) é alterado.
4. Fechar a aba, o painel ou a janela encerra os processos dela.
5. Continua visível, com a mensagem, o painel cujo shell falhou nos primeiros 5 segundos ou antes de ser usado, e o do SSH que caiu. Sair de um
   servidor ou de um shell usado fecha o painel, mesmo que o último comando tenha falhado.
6. Toda colagem passa pela mesma conferência: atalho, menu, `Shift+Insert`, botão do meio do mouse e arquivo arrastado.
7. O prompt do Kali só troca o prompt de fábrica do PowerShell. O que o `$PROFILE` definir continua valendo.
8. Janela de administrador e janela comum nunca dividem o processo, o log nem os dados do WebView. Só a
   configuração é a mesma.
9. Sem pasta pedida, o shell começa na pasta de onde o programa foi chamado; por atalho, na do usuário.

## Entradas inválidas

| Entrada                                                     | O que acontece                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| Arquivo de configuração corrompido                          | Vira cópia `.invalido`, o aplicativo abre com o padrão e avisa         |
| Arquivo de configuração ilegível                            | O aplicativo abre com o padrão, avisa e não altera o arquivo           |
| Configuração alterada por outro processo                    | Recusa gravar por cima e pede para abrir de novo                       |
| Pasta de dados sem permissão de escrita                     | O aplicativo termina com código 1                                      |
| Valor fora da faixa (fonte, opacidade, histórico)           | Recusado com a mensagem do campo; o arquivo não muda                   |
| Host ou usuário SSH com `-` no início, espaço ou símbolo    | Recusado: viraria opção do `ssh`                                       |
| Atalho repetido ou sem tecla                                | Recusado, dizendo qual ação já usa                                     |
| Pasta pedida que não existe, ou que é um arquivo            | Avisa e abre na pasta do usuário                                       |
| Confirmação do Windows recusada ao abrir como administrador | Nada acontece                                                          |
| Perfil que não existe mais (WSL removido)                   | Mensagem clara e oferta do perfil padrão                               |
| Colar várias linhas                                         | Mostra o texto e pede confirmação quando o shell não protege a colagem |

## Riscos

| Risco                                       | Tratamento                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Página comprometida ganha o shell           | CSP sem origem externa, nenhum conteúdo remoto, permissões mínimas do Tauri                                                 |
| Saída maliciosa (`cat` em arquivo hostil)   | Título e links tratados como texto; só `http` e `https` abrem, com Ctrl+clique, e o endereço real aparece ao passar o mouse |
| Nome de arquivo arrastado vira comando      | O caminho vai entre aspas do próprio shell, sem quebra de linha executar sozinha                                            |
| Janela comum ganha poderes de administrador | Processos separados, e o Windows confirma cada abertura                                                                     |
| Colagem com caracteres de controle          | Removidos antes de chegar ao shell                                                                                          |
| Saída muito rápida trava a tela             | A saída segue em lotes, e o Rust para de ler até a tela confirmar                                                           |
| Recarregar a página perderia as sessões     | Atalhos e menu do navegador desligados                                                                                      |
| Dado sensível em log                        | O log registra perfil, duração e código de saída; nunca o que foi digitado ou exibido                                       |

## Onde os testes entram

- **Rust:** validação, montagem de comando, controle de fluxo, arquivo de configuração e sessão com terminal real.
- **TypeScript:** árvore de painéis, abas, atalhos, temas, colagem e a tela inteira com um backend falso.
- **Ponta a ponta:** o aplicativo compilado, com shells de verdade.
- **Máquina:** o instalador, a segunda abertura e um arquivo arrastado com o mouse. Só no Windows.

## Fora do alcance

- **Terminal padrão do Windows:** programas de console e `.bat` abertos pelo Explorer continuam na janela do
  Windows.
- **Menu novo do Windows 11:** só aceita programas empacotados pela loja. O item fica em "Mostrar mais opções".
- **Arrastar do Explorer para uma janela de administrador:** o Windows bloqueia, como em qualquer programa.
