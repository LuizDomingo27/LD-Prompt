/** Temas de fábrica e as cores que a janela e o terminal derivam deles. */

import type { Configuracoes } from './contrato/Configuracoes';
import type { Tema } from './contrato/Tema';

/** O mesmo limite que o Rust confere. */
export const MAXIMO_NOME_TEMA = 40;
const FINAL_DA_COPIA = ' (cópia)';
const ID_ESCURO = 'kali-dark';
const ID_CLARO = 'kali-light';
/** Contraste mínimo da WCAG para texto. O Kali-Light oficial tem amarelo e cinza sobre branco. */
const CONTRASTE_LEGIVEL = 4.5;
/** Abaixo disto em relação ao branco, a cor é clara e pede texto escuro. */
const CONTRASTE_DE_COR_CLARA = 3;
const PASSO_ESCURECER = 0.97;
const BRANCO = '#ffffff';
const PRETO = '#000000';
const CONTRASTE_ORIGINAL = 1;
const LUMINOSIDADE_MEDIA = 128;

const CORES_KALI = [
  ['#1f2229', '#d41919', '#5ebdab', '#fea44c', '#367bf0', '#9755b3', '#49aee6', '#e6e6e6'],
  ['#198388', '#ec0101', '#47d4b9', '#ff8a18', '#277fff', '#962ac3', '#05a1f7', '#ffffff'],
].flat();

const KALI_DARK: Tema = {
  id: ID_ESCURO,
  nome: 'Kali Dark',
  fundo: '#23252e',
  texto: '#ffffff',
  cursor: '#ffffff',
  selecao: '#2b62c0',
  cores: CORES_KALI,
};

export const TEMAS_DE_FABRICA: readonly Tema[] = [
  KALI_DARK,
  {
    id: ID_CLARO,
    nome: 'Kali Light',
    fundo: '#ffffff',
    texto: '#23252e',
    cursor: '#23252e',
    selecao: '#b9d3ff',
    cores: CORES_KALI,
  },
  {
    id: 'dracula',
    nome: 'Dracula',
    fundo: '#282a36',
    texto: '#f8f8f2',
    cursor: '#f8f8f2',
    selecao: '#44475a',
    cores: [
      ['#21222c', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2'],
      ['#6272a4', '#ff6e6e', '#69ff94', '#ffffa5', '#d6acff', '#ff92df', '#a4ffff', '#ffffff'],
    ].flat(),
  },
  {
    id: 'nord',
    nome: 'Nord',
    fundo: '#2e3440',
    texto: '#d8dee9',
    cursor: '#d8dee9',
    selecao: '#434c5e',
    cores: [
      ['#3b4252', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#88c0d0', '#e5e9f0'],
      ['#4c566a', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#8fbcbb', '#eceff4'],
    ].flat(),
  },
];

/** Nome de cada uma das 16 cores, na ordem ANSI usada por `Tema.cores`. */
export const NOMES_DAS_CORES = [
  ...['Preto', 'Vermelho', 'Verde', 'Amarelo', 'Azul', 'Magenta', 'Ciano', 'Branco'],
  ...['Preto intenso', 'Vermelho intenso', 'Verde intenso', 'Amarelo intenso'],
  ...['Azul intenso', 'Magenta intenso', 'Ciano intenso', 'Branco intenso'],
] as const;

const CHAVES_DO_TERMINAL = [
  ...['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'],
  ...['brightBlack', 'brightRed', 'brightGreen', 'brightYellow'],
  ...['brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'],
] as const;

export interface PaletaTerminal {
  readonly cores: Readonly<Record<string, string>>;
  readonly contrasteMinimo: number;
}

export function temaEmUso(configuracoes: Configuracoes, sistemaEscuro: boolean): Tema {
  const { temaId, acompanharSistema } = configuracoes.aparencia;
  const doSistema = sistemaEscuro ? ID_ESCURO : ID_CLARO;
  const procurado = acompanharSistema ? doSistema : temaId;
  const todos = [...TEMAS_DE_FABRICA, ...configuracoes.temas];
  return todos.find((tema) => tema.id === procurado) ?? KALI_DARK;
}

export function paletaDoTerminal(tema: Tema): PaletaTerminal {
  const ansi = CHAVES_DO_TERMINAL.map((chave, i) => [chave, tema.cores[i] ?? tema.texto]);
  return {
    contrasteMinimo: ehClaro(tema) ? CONTRASTE_LEGIVEL : CONTRASTE_ORIGINAL,
    cores: {
      ...(Object.fromEntries(ansi) as Record<string, string>),
      // Fundo transparente: quem pinta é a janela, para a opacidade valer uma vez só.
      background: `${tema.fundo}00`,
      foreground: tema.texto,
      cursor: tema.cursor,
      cursorAccent: tema.fundo,
      selectionBackground: tema.selecao,
      scrollbarSliderBackground: `${tema.texto}33`,
      scrollbarSliderHoverBackground: `${tema.texto}55`,
      scrollbarSliderActiveBackground: `${tema.texto}77`,
    },
  };
}

export function ehClaro(tema: Tema): boolean {
  const [vermelho, verde, azul] = componentes(tema.fundo);
  return vermelho * 0.299 + verde * 0.587 + azul * 0.114 > LUMINOSIDADE_MEDIA;
}

export function corComOpacidade(cor: string, porcentagem: number): string {
  return `rgb(${componentes(cor).join(' ')} / ${porcentagem}%)`;
}

/** Cor de botão e de item escolhido: a de destaque do tema, ajustada para o texto ser legível. */
export function destaqueLegivel(cor: string): { fundo: string; texto: string } {
  if (contraste(cor, BRANCO) < CONTRASTE_DE_COR_CLARA) return { fundo: cor, texto: PRETO };
  let fundo = cor;
  while (contraste(fundo, BRANCO) < CONTRASTE_LEGIVEL) fundo = escurecer(fundo);
  return { fundo, texto: BRANCO };
}

/** Contraste entre duas cores, de 1 a 21, pela fórmula da WCAG 2.2. */
export function contraste(umaCor: string, outraCor: string): number {
  const [maior, menor] = [luminancia(umaCor), luminancia(outraCor)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (maior + 0.05) / (menor + 0.05);
}

/** O nome é encurtado para a cópia da cópia ainda caber no limite. */
export function copiarTema(tema: Tema, id: string): Tema {
  const inicio = tema.nome.slice(0, MAXIMO_NOME_TEMA - FINAL_DA_COPIA.length);
  return { ...structuredClone(tema), id, nome: inicio + FINAL_DA_COPIA };
}

function luminancia(cor: string): number {
  const [vermelho, verde, azul] = componentes(cor).map((canal) => {
    const parte = canal / 255;
    return parte <= 0.04045 ? parte / 12.92 : ((parte + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return vermelho * 0.2126 + verde * 0.7152 + azul * 0.0722;
}

function escurecer(cor: string): string {
  const canais = componentes(cor).map((canal) =>
    Math.floor(canal * PASSO_ESCURECER)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${canais.join('')}`;
}

function componentes(cor: string): [number, number, number] {
  const canal = (inicio: number) => Number.parseInt(cor.slice(inicio, inicio + 2), 16);
  return [canal(1), canal(3), canal(5)];
}
