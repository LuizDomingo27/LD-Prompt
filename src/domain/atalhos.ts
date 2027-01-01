/** Ações do terminal e as teclas de cada uma. As de fábrica seguem o terminal do Kali. */

const ACOES_FIXAS = {
  novaAba: { rotulo: 'Nova aba', padrao: 'Ctrl+Shift+T' },
  novaJanela: { rotulo: 'Nova janela', padrao: 'Ctrl+Shift+N' },
  fecharAba: { rotulo: 'Fechar aba', padrao: 'Ctrl+Shift+W' },
  sair: { rotulo: 'Fechar janela', padrao: 'Ctrl+Shift+Q' },
  renomearAba: { rotulo: 'Renomear aba', padrao: 'Alt+Shift+S' },
  proximaAba: { rotulo: 'Próxima aba', padrao: 'Ctrl+PageDown' },
  abaAnterior: { rotulo: 'Aba anterior', padrao: 'Ctrl+PageUp' },
  dividirLadoALado: { rotulo: 'Dividir lado a lado', padrao: 'Ctrl+Shift+R' },
  dividirEmpilhado: { rotulo: 'Dividir em cima e embaixo', padrao: 'Ctrl+Shift+D' },
  fecharPainel: { rotulo: 'Fechar painel', padrao: 'Ctrl+Shift+E' },
  painelEsquerda: { rotulo: 'Ir para o painel à esquerda', padrao: 'Alt+Esquerda' },
  painelDireita: { rotulo: 'Ir para o painel à direita', padrao: 'Alt+Direita' },
  painelCima: { rotulo: 'Ir para o painel de cima', padrao: 'Alt+Cima' },
  painelBaixo: { rotulo: 'Ir para o painel de baixo', padrao: 'Alt+Baixo' },
  copiar: { rotulo: 'Copiar', padrao: 'Ctrl+Shift+C' },
  colar: { rotulo: 'Colar', padrao: 'Ctrl+Shift+V' },
  selecionarTudo: { rotulo: 'Selecionar tudo', padrao: 'Ctrl+Shift+A' },
  limpar: { rotulo: 'Limpar terminal', padrao: '' },
  buscar: { rotulo: 'Buscar', padrao: 'Ctrl+Shift+F' },
  aumentarFonte: { rotulo: 'Aumentar fonte', padrao: 'Ctrl++' },
  diminuirFonte: { rotulo: 'Diminuir fonte', padrao: 'Ctrl+-' },
  restaurarFonte: { rotulo: 'Tamanho original da fonte', padrao: 'Ctrl+0' },
  telaCheia: { rotulo: 'Tela cheia', padrao: 'F11' },
  preferencias: { rotulo: 'Preferências', padrao: 'Ctrl+,' },
  aba1: { rotulo: 'Ir para a aba 1', padrao: 'Alt+1' },
  aba2: { rotulo: 'Ir para a aba 2', padrao: 'Alt+2' },
  aba3: { rotulo: 'Ir para a aba 3', padrao: 'Alt+3' },
  aba4: { rotulo: 'Ir para a aba 4', padrao: 'Alt+4' },
  aba5: { rotulo: 'Ir para a aba 5', padrao: 'Alt+5' },
  aba6: { rotulo: 'Ir para a aba 6', padrao: 'Alt+6' },
  aba7: { rotulo: 'Ir para a aba 7', padrao: 'Alt+7' },
  aba8: { rotulo: 'Ir para a aba 8', padrao: 'Alt+8' },
  aba9: { rotulo: 'Ir para a aba 9', padrao: 'Alt+9' },
} as const;

export type Acao = keyof typeof ACOES_FIXAS;
export type AtalhosPersonalizados = Readonly<Partial<Record<string, string>>>;

export const ACOES: Readonly<Record<Acao, { rotulo: string; padrao: string }>> = ACOES_FIXAS;
export const LISTA_ACOES = Object.keys(ACOES) as Acao[];

const NOMES_DE_TECLA: Readonly<Record<string, string>> = {
  ArrowLeft: 'Esquerda',
  ArrowRight: 'Direita',
  ArrowUp: 'Cima',
  ArrowDown: 'Baixo',
  ' ': 'Espaço',
  // No teclado americano o + fica no = com Shift; as duas servem para o zoom.
  '=': '+',
};
const MODIFICADORES = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'Dead', 'Process']);
const TECLA_DE_FUNCAO = /^F\d{1,2}$/;
const LETRA = /^\p{L}$/u;
/** `Ctrl+letra` e `Alt+letra` são comandos do shell, como `Ctrl+C` e `Alt+B`. */
const TECLAS_DO_SHELL = /^(Ctrl|Alt)\+\p{L}$/u;

/** Combinação por extenso, como `Ctrl+Shift+T`, ou `undefined` se não for um atalho. */
export function teclasDoEvento(evento: KeyboardEvent): string | undefined {
  if (MODIFICADORES.has(evento.key) || evento.getModifierState('AltGraph')) return undefined;
  const tecla = NOMES_DE_TECLA[evento.key] ?? evento.key;
  const ehSimbolo = tecla.length === 1 && !LETRA.test(tecla);
  const partes = [
    evento.ctrlKey && 'Ctrl',
    evento.altKey && 'Alt',
    // O símbolo já diz se o Shift foi usado: guardar os dois dependeria do teclado.
    evento.shiftKey && !ehSimbolo && 'Shift',
    tecla.length === 1 ? tecla.toUpperCase() : tecla,
  ];
  return partes.filter((parte) => parte !== false).join('+');
}

export function teclasDaAcao(acao: Acao, personalizados: AtalhosPersonalizados): string {
  return personalizados[acao] ?? ACOES[acao].padrao;
}

export function mapaDeAtalhos(personalizados: AtalhosPersonalizados): Map<string, Acao> {
  const pares = LISTA_ACOES.map((acao) => [teclasDaAcao(acao, personalizados), acao] as const);
  return new Map(pares.filter(([teclas]) => teclas !== ''));
}

export function acaoDoEvento(
  evento: KeyboardEvent,
  mapa: ReadonlyMap<string, Acao>,
): Acao | undefined {
  const teclas = teclasDoEvento(evento);
  return teclas === undefined ? undefined : mapa.get(teclas);
}

/** Motivo para recusar a combinação, ou `undefined` se ela pode ser usada. */
export function conferirAtalho(
  acao: Acao,
  teclas: string,
  personalizados: AtalhosPersonalizados,
): string | undefined {
  const partes = descreverTeclas(teclas);
  const temModificador = partes.includes('Ctrl') || partes.includes('Alt');
  if (!temModificador && !TECLA_DE_FUNCAO.test(teclas)) return 'Combine com Ctrl ou Alt.';
  if (TECLAS_DO_SHELL.test(teclas)) return 'Esta combinação é usada pelo shell. Junte o Shift.';
  const dona = mapaDeAtalhos(personalizados).get(teclas);
  if (dona !== undefined && dona !== acao) return `Já usado por "${ACOES[dona].rotulo}".`;
  return undefined;
}

/** Separa `Ctrl++` em `['Ctrl', '+']` para desenhar cada tecla. */
export function descreverTeclas(teclas: string): string[] {
  if (teclas === '') return [];
  const terminaEmMais = teclas.endsWith('++');
  const partes = (terminaEmMais ? teclas.slice(0, -2) : teclas).split('+');
  return terminaEmMais ? [...partes, '+'] : partes;
}
