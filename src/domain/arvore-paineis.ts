/** Disposição dos painéis de uma aba: cada divisão tem exatamente dois lados. */

export type Direcao = 'ladoALado' | 'empilhado';
export type Sentido = 'esquerda' | 'direita' | 'cima' | 'baixo';

export interface Painel {
  readonly tipo: 'painel';
  readonly id: string;
}

export interface Divisao {
  readonly tipo: 'divisao';
  readonly id: string;
  readonly direcao: Direcao;
  /** Parte do espaço que fica com o `primeiro`, de 0 a 1. */
  readonly proporcao: number;
  readonly primeiro: No;
  readonly segundo: No;
}

export type No = Painel | Divisao;

interface Retangulo {
  readonly x: number;
  readonly y: number;
  readonly largura: number;
  readonly altura: number;
}

const METADE = 0.5;
export const PROPORCAO_MINIMA = 0.1;
export const PROPORCAO_MAXIMA = 0.9;
/** Folga para comparar bordas calculadas com números fracionários. */
const FOLGA = 1e-6;

export function novoPainel(id: string): Painel {
  return { tipo: 'painel', id };
}

export function paineis(no: No): string[] {
  return no.tipo === 'painel' ? [no.id] : [...paineis(no.primeiro), ...paineis(no.segundo)];
}

/** Divide o painel `alvo` ao meio; o novo fica à direita ou embaixo. */
export function dividir(
  no: No,
  alvo: string,
  direcao: Direcao,
  novos: { painel: string; divisao: string },
): No {
  if (no.tipo === 'divisao') {
    return {
      ...no,
      primeiro: dividir(no.primeiro, alvo, direcao, novos),
      segundo: dividir(no.segundo, alvo, direcao, novos),
    };
  }
  if (no.id !== alvo) return no;
  const segundo = novoPainel(novos.painel);
  return { tipo: 'divisao', id: novos.divisao, direcao, proporcao: METADE, primeiro: no, segundo };
}

/** Retira o painel e entrega o espaço ao irmão. Sem painéis, devolve `undefined`. */
export function remover(no: No, alvo: string): No | undefined {
  if (no.tipo === 'painel') return no.id === alvo ? undefined : no;
  const primeiro = remover(no.primeiro, alvo);
  const segundo = remover(no.segundo, alvo);
  if (primeiro && segundo) return { ...no, primeiro, segundo };
  return primeiro ?? segundo;
}

export function limitarProporcao(proporcao: number): number {
  if (Number.isNaN(proporcao)) return METADE;
  return Math.min(PROPORCAO_MAXIMA, Math.max(PROPORCAO_MINIMA, proporcao));
}

export function ajustarProporcao(no: No, divisao: string, proporcao: number): No {
  if (no.tipo === 'painel') return no;
  if (no.id === divisao) return { ...no, proporcao: limitarProporcao(proporcao) };
  return {
    ...no,
    primeiro: ajustarProporcao(no.primeiro, divisao, proporcao),
    segundo: ajustarProporcao(no.segundo, divisao, proporcao),
  };
}

/** Painel encostado no `atual` naquele sentido; havendo vários, o de maior contato. */
export function vizinho(raiz: No, atual: string, sentido: Sentido): string | undefined {
  const posicoes = new Map(posicionar(raiz, { x: 0, y: 0, largura: 1, altura: 1 }));
  const origem = posicoes.get(atual);
  if (!origem) return undefined;
  let melhor: { id: string; contato: number } | undefined;
  for (const [id, destino] of posicoes) {
    const contato = encostados(origem, destino, sentido)
      ? contatoEntre(origem, destino, sentido)
      : 0;
    if (contato > FOLGA && contato > (melhor?.contato ?? 0)) melhor = { id, contato };
  }
  return melhor?.id;
}

function posicionar(no: No, area: Retangulo): [string, Retangulo][] {
  if (no.tipo === 'painel') return [[no.id, area]];
  const { x, y, largura, altura } = area;
  const p = no.proporcao;
  const [primeira, segunda]: [Retangulo, Retangulo] =
    no.direcao === 'ladoALado'
      ? [
          { x, y, largura: largura * p, altura },
          { x: x + largura * p, y, largura: largura * (1 - p), altura },
        ]
      : [
          { x, y, largura, altura: altura * p },
          { x, y: y + altura * p, largura, altura: altura * (1 - p) },
        ];
  return [...posicionar(no.primeiro, primeira), ...posicionar(no.segundo, segunda)];
}

function encostados(de: Retangulo, para: Retangulo, sentido: Sentido): boolean {
  const distancia = {
    esquerda: de.x - (para.x + para.largura),
    direita: para.x - (de.x + de.largura),
    cima: de.y - (para.y + para.altura),
    baixo: para.y - (de.y + de.altura),
  }[sentido];
  return Math.abs(distancia) < FOLGA;
}

function contatoEntre(a: Retangulo, b: Retangulo, sentido: Sentido): number {
  const emColuna = sentido === 'cima' || sentido === 'baixo';
  return emColuna
    ? sobreposicao(a.x, a.largura, b.x, b.largura)
    : sobreposicao(a.y, a.altura, b.y, b.altura);
}

function sobreposicao(
  inicioA: number,
  tamanhoA: number,
  inicioB: number,
  tamanhoB: number,
): number {
  return Math.min(inicioA + tamanhoA, inicioB + tamanhoB) - Math.max(inicioA, inicioB);
}
