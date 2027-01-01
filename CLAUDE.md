## 2. Princípios fundamentais

- **KISS** — prefira a solução mais simples que resolva o problema.
- **DRY** — elimine duplicação de _conhecimento_, mas não abstraia cedo demais (regra dos três: abstraia na terceira repetição).
- **YAGNI** — não implemente o que ainda não é necessário.
- **SOLID** — aplique com bom senso, especialmente responsabilidade única e inversão de dependência.
- **Separação de responsabilidades** — cada módulo, classe e função tem um motivo claro para existir e para mudar.
- **Fail fast** — valide cedo e falhe com mensagem clara, em vez de propagar estado inválido.
- **Legibilidade vence esperteza.** Código é lido muito mais vezes do que escrito.
- **Refatoração sempre que preciso.** - Um codigo ou funcção sempre pode ser refatorada para uma melhor performance.

### Estrutura de pastas sugerida

```
projeto/
├── src/
│   ├── presentation/      # UI, rotas, CLI
│   ├── services/          # casos de uso
│   ├── domain/            # entidades, regras, exceções de domínio
│   ├── infrastructure/    # repositórios, clientes externos, banco
│   ├── config/            # configuração e leitura de ambiente
│   └── shared/            # utilitários realmente genéricos
├── tests/
│   ├── unit/
│   └── integration/
├── docs/
├── .env.example
├── README.md
└── CLAUDE.md
```

---

## 4. Clean Code

### Nomes

- Nomes **revelam intenção**: `valor_total_em_aberto`, não `vt` nem `x`.
- Funções são **verbos** (`calcular_juros`), classes e variáveis são **substantivos**.
- Booleanos soam como pergunta: `esta_vencido`, `tem_permissao`.
- Evite abreviações obscuras, nomes genéricos (`data`, `info`, `temp`, `aux`) e prefixos redundantes.
- Use um único idioma de forma consistente para identificadores no projeto (e siga o já adotado).

### Funções

- Fazem **uma coisa só** e fazem bem.
- Curtas (idealmente até ~20–30 linhas) e com poucos parâmetros (até 3–4; acima disso, agrupe em objeto/estrutura).
- Sem efeitos colaterais ocultos. Se altera estado, o nome deixa isso claro.
- Evite parâmetros booleanos que mudam o comportamento (_flag arguments_); crie duas funções.
- Prefira **retornos antecipados** (_guard clauses_) a `if` aninhado em vários níveis.
- Máximo de ~2–3 níveis de indentação.

### Comentários e documentação

- O código deve se explicar. Comentário explica o **porquê**, nunca o **o quê**.
- Remova código comentado (o histórico está no Git).
- Documente APIs públicas (docstrings/JSDoc) com propósito, parâmetros, retorno e exceções.
- Nada de números e textos mágicos: use **constantes nomeadas** ou configuração.

### Organização

- Imports organizados e sem uso removidos.
- Sem código morto, sem `TODO` esquecido sem dono/contexto.
- Formatação automática (formatter) e linter obrigatórios; não discuta estilo em revisão.
- Prefira **imutabilidade** e funções puras sempre que possível.
- Prefira composição a herança.

---

## 5. Tratamento de erros (obrigatório em todo o código)

Todo código que pode falhar **deve tratar a falha de forma explícita**. Isso inclui I/O (arquivo, rede, banco), parsing, conversão de tipos, entrada do usuário e chamadas externas.

1. **Nunca engula exceções.** Proibido `except: pass` / `catch {}` vazio.
2. **Capture exceções específicas**, não a genérica (`Exception`/`Error`), exceto no ponto de entrada mais externo para registrar e responder com segurança.
3. **Valide entradas nas bordas** do sistema (tipo, faixa, formato, nulidade) e falhe cedo com mensagem clara.
4. **Use exceções de domínio próprias** (`SaldoInsuficienteError`, `RegistroNaoEncontradoError`) em vez de erros genéricos com strings.
5. **Preserve a causa original** ao relançar (`raise NovaExcecao(...) from erro`, `cause` em JS) para não perder o _stack trace_.
6. **Trate no nível certo.** Capture onde é possível fazer algo útil (recuperar, tentar de novo, traduzir o erro); caso contrário, deixe propagar.
7. **Libere recursos sempre:** use `with`/`try-finally`/`using` para arquivos, conexões e transações.
8. **Transações:** em falha, faça _rollback_ e deixe o estado consistente.
9. **Mensagens de erro:**
   - para o **usuário**: claras, em linguagem simples, sem detalhes internos;
   - para o **log**: completas, com contexto (o que se tentava fazer, identificadores relevantes) e _stack trace_.
10. **Nunca exponha** senhas, tokens, SQL, caminhos internos ou _stack traces_ ao usuário final.
11. **Retentativas** apenas para falhas transitórias, com limite e _backoff_; nunca em loop infinito.
12. **Timeouts** em toda chamada de rede ou operação externa.
13. **Não use exceção como fluxo de controle normal.**
14. Documente quais exceções cada função pública pode lançar.

Exemplo (Python):

```python
def carregar_cliente(repo: ClienteRepository, cliente_id: int) -> Cliente:
    if cliente_id <= 0:
        raise ValueError("cliente_id deve ser um inteiro positivo")
    try:
        cliente = repo.buscar_por_id(cliente_id)
    except DatabaseError as erro:
        logger.exception("Falha ao buscar cliente id=%s", cliente_id)
        raise RepositorioIndisponivelError("Não foi possível consultar clientes") from erro
    if cliente is None:
        raise ClienteNaoEncontradoError(cliente_id)
    return cliente
```

---

## 6. Testes

- Todo código novo de regra de negócio vem com **testes automatizados**; toda correção de bug vem com um teste que reproduz o bug.
- Pirâmide de testes: muitos **unitários** (rápidos, isolados), alguns de **integração** (banco, APIs), poucos de **ponta a ponta**.
- Padrão **Arrange–Act–Assert** (ou Given–When–Then); um conceito por teste.
- Nome do teste descreve o comportamento: `test_calcula_juros_para_titulo_vencido`.
- Testes **independentes e determinísticos**: sem ordem implícita, sem depender de horário, aleatoriedade ou rede real (use _mocks_/_fakes_/relógio injetável).
- Cubra **caminhos de erro e casos de borda** (nulo, vazio, limites, valores inválidos), não só o caminho feliz.
- Use bancos temporários/em memória em testes de integração; nunca dados de produção.
- A suíte deve passar antes de qualquer _commit_/PR. Não desabilite teste que falha para "passar".
- Cobertura é um indicador, não o objetivo: priorize regras críticas.

---

## 7. Segurança

- **Nunca** versione segredos (senhas, tokens, chaves). Use variáveis de ambiente ou cofre de segredos e mantenha um `.env.example` sem valores reais.
- **Trate toda entrada como não confiável:** valide, sanitize e use _allowlists_.
- **SQL:** sempre consultas **parametrizadas**; nunca concatene entrada do usuário em SQL.
- **Princípio do menor privilégio** para usuários de banco, tokens e permissões.
- Senhas com _hash_ forte e _salt_ (bcrypt/argon2); nunca em texto puro.
- Dados pessoais e sensíveis: colete o mínimo, proteja em repouso e em trânsito, e siga a **LGPD**/regulação aplicável.
- Não registre dados sensíveis em log.
- Mantenha dependências **atualizadas** e revise vulnerabilidades conhecidas.
- Tenha cuidado com `eval`, `exec`, desserialização insegura e execução de comandos de shell com entrada externa.
- Use HTTPS, valide certificados e configure CORS/CSRF corretamente em aplicações web.

---

## 8. Banco de dados

- Mudanças de esquema via **migrações versionadas**, nunca manuais e sem registro.
- Defina **chaves primárias, chaves estrangeiras, restrições** (`NOT NULL`, `UNIQUE`, `CHECK`) e **índices** adequados às consultas reais.
- Evite o problema **N+1**; busque dados em lote ou com _joins_.
- Selecione apenas as colunas necessárias; evite `SELECT *` em código de produção.
- Use **transações** para operações que precisam ser atômicas.
- Acesso a dados somente pela camada de infraestrutura (repositórios).
- Faça **backup** antes de operações destrutivas ou migrações em massa e teste a restauração.
- Armazene valores monetários com tipo decimal/inteiro em centavos, nunca _float_.
- Datas em formato consistente (preferencialmente UTC no armazenamento) e com fuso tratado explicitamente.

---

## 9. Logging e observabilidade

- Use **logging estruturado** com níveis corretos: `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`.
- Não use `print` para diagnóstico em código de produção.
- Inclua contexto útil (IDs, operação, duração); **nunca** dados sensíveis.
- Registre erros **uma vez**, no ponto onde são tratados, para evitar logs duplicados.
- Em sistemas maiores, adote métricas, _health checks_ e rastreamento de requisições.

---

## 10. Performance

- **Meça antes de otimizar.** Otimização prematura é fonte de complexidade; use _profiling_.
- Escolha estruturas de dados e algoritmos adequados (atenção à complexidade em laços aninhados).
- Processe dados grandes em **lotes/streaming**, evitando carregar tudo em memória.
- Use _cache_ com estratégia clara de invalidação e apenas onde há ganho medido.
- Evite I/O repetido dentro de laços (consultas ao banco, leitura de arquivo, chamadas de rede).

---

## 11. Git e controle de versão

- **Commits pequenos, atômicos e coesos**, cada um compilando e passando nos testes.
- Mensagens no padrão **Conventional Commits**:
  `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `perf:`, `build:`, `ci:`.
  Ex.: `fix(cobranca): corrige cálculo de juros em títulos vencidos`
- Uma branch por tarefa (`feat/...`, `fix/...`); `main` sempre estável e _deployável_.
- **Nunca** faça _commit_ direto na `main` nem `push --force` em branches compartilhadas.
- Pull Requests pequenos, com descrição do **o quê**, **por quê** e **como testar**.
- Não versione artefatos gerados, binários grandes, dependências instaladas, bancos locais ou segredos; mantenha um `.gitignore` correto.

---

## 12. Revisão de código (checklist)

Antes de abrir ou aprovar um PR, verifique:

- [ ] Resolve o problema pedido, sem escopo extra?
- [ ] Respeita a separação em camadas?
- [ ] Nomes claros e funções pequenas?
- [ ] Erros tratados explicitamente, sem exceções engolidas?
- [ ] Entradas validadas e sem riscos de segurança (SQL injection, segredos)?
- [ ] Testes novos/atualizados e passando?
- [ ] Sem duplicação, código morto, `print`/`console.log` de depuração?
- [ ] Documentação e `README` atualizados, se necessário?
- [ ] Migrações e mudanças de configuração descritas?

---

## 13. Documentação

- O **README** deve explicar: o que o projeto faz, pré-requisitos, instalação, configuração (variáveis de ambiente), como executar, como testar e estrutura de pastas.
- Registre decisões de arquitetura relevantes (ADR) com contexto, decisão e consequências.
- Mantenha a documentação **junto do código** e atualize-a na mesma mudança que altera o comportamento.
- Mantenha um `CHANGELOG` para mudanças relevantes entre versões.

---

## 14. Definição de "Pronto"

Uma tarefa só está concluída quando:

1. O código funciona e atende ao requisito pedido.
2. Está organizado em camadas, legível e sem duplicação.
3. Os erros relevantes são tratados e as entradas validadas.
4. Há testes cobrindo o comportamento novo e os casos de borda; toda a suíte passa.
5. Linter, formatter e checagem de tipos passam sem erros (em Node/TS: `eslint`, `prettier` e `tsc --noEmit`).
6. Não há segredos, código morto ou logs de depuração.
7. A documentação foi atualizada.
8. O resumo final informa o que mudou, o que não foi feito e riscos conhecidos.

---

## 15. Regras de ouro

> 1. Código simples, legível e testado vale mais que código "esperto".
> 2. Nunca ignore um erro; trate-o ou propague-o com contexto.
> 3. Nunca coloque segredos ou regra de negócio onde não devem estar.
> 4. Cada camada, uma responsabilidade.
> 5. Na dúvida, pergunte; ao terminar, verifique.
> 6. Rode sempre a suite completa apos o termino da tarefa ,Nunca rode a suite completa mais de uma vez, so rode aquilo que foi corrigido.
> 7. Use sempre as Skills para analise de seguranca -> "securyt-luiz"
> 8. Use sempre as Skills para performance-algoritimo-> "analise-algoritimo-fucntion-luiz "
> 9. Use sempre as Skills para Refactore -> "/refactor-luiz"
> 10. Use sempre as Skills para code-review -> "/mattpocock-skills:code-review"
> 11. Faca sempre os teste de QA
> 12. Comece sempre com TDD: escreva o teste que falha antes do código (vermelho → verde → refatorar), em toda implementação e correção
> 13. Toda página nova ou redesenhada usa OBRIGATORIAMENTE a Skill "Emil" (`emil:emil-design-eng`) como ferramenta principal do design: visual moderno, no padrão das maiores empresas e dos sites mais modernos (estilo app), com movimento curto e de saída forte, botões que respondem ao toque, movimento reduzido respeitado, conferida no celular (375 px) e nos temas do sistema da APPLE.
> 14. Use as Skill de Animacao e de designer da APPLE da Emill.
> 15. Evitar que o app tenha aparencia de IA, sempre com a cara e animacao proficional.
> 16. Usar sempre a Skill para iniciar nova fase "mattpocock-skills:implement" (`mattpocock-skills:implement`)
> 17. Nunca rode a suite completa mais de uma vez, se deu erro, rode apenas as partes a qual foram corrigidas.
