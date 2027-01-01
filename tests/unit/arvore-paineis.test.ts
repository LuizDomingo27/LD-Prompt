import { describe, expect, it } from 'vitest';
import {
  ajustarProporcao,
  dividir,
  novoPainel,
  paineis,
  remover,
  vizinho,
  type No,
} from '@/domain/arvore-paineis';

/** Monta: `a` à esquerda; à direita, `b` em cima de `c`. */
function tresPaineis(): No {
  const doisLados = dividir(novoPainel('a'), 'a', 'ladoALado', { painel: 'b', divisao: 'd1' });
  return dividir(doisLados, 'b', 'empilhado', { painel: 'c', divisao: 'd2' });
}

describe('dividir', () => {
  it('coloca o painel novo depois do dividido, metade para cada', () => {
    const arvore = dividir(novoPainel('a'), 'a', 'ladoALado', { painel: 'b', divisao: 'd1' });
    expect(paineis(arvore)).toEqual(['a', 'b']);
    expect(arvore).toMatchObject({ direcao: 'ladoALado', proporcao: 0.5 });
  });

  it('divide só o painel escolhido', () => {
    expect(paineis(tresPaineis())).toEqual(['a', 'b', 'c']);
    expect(tresPaineis()).toMatchObject({ segundo: { direcao: 'empilhado' } });
  });
});

describe('remover', () => {
  it('entrega o espaço ao irmão', () => {
    expect(remover(tresPaineis(), 'b')).toMatchObject({
      primeiro: { id: 'a' },
      segundo: { tipo: 'painel', id: 'c' },
    });
  });

  it('não sobra nada ao remover o último', () => {
    expect(remover(novoPainel('a'), 'a')).toBeUndefined();
  });

  it('ignora um painel que não existe', () => {
    expect(remover(tresPaineis(), 'x')).toEqual(tresPaineis());
  });
});

describe('ajustarProporcao', () => {
  it('muda só a divisão escolhida', () => {
    const arvore = ajustarProporcao(tresPaineis(), 'd2', 0.3);
    expect(arvore).toMatchObject({ proporcao: 0.5, segundo: { proporcao: 0.3 } });
  });

  it.each([
    [-1, 0.1],
    [0.02, 0.1],
    [0.99, 0.9],
    [Number.NaN, 0.5],
  ])('não deixa um painel sumir: %s vira %s', (pedida, aplicada) => {
    expect(ajustarProporcao(tresPaineis(), 'd1', pedida)).toMatchObject({ proporcao: aplicada });
  });
});

describe('vizinho', () => {
  it.each([
    ['a', 'direita', 'b'],
    ['b', 'baixo', 'c'],
    ['c', 'cima', 'b'],
    ['c', 'esquerda', 'a'],
  ] as const)('de %s para %s chega em %s', (de, sentido, para) => {
    expect(vizinho(tresPaineis(), de, sentido)).toBe(para);
  });

  it('fica parado na borda', () => {
    expect(vizinho(tresPaineis(), 'a', 'esquerda')).toBeUndefined();
    expect(vizinho(tresPaineis(), 'a', 'cima')).toBeUndefined();
  });

  it('prefere o painel com mais contato', () => {
    const arvore = ajustarProporcao(tresPaineis(), 'd2', 0.2);
    expect(vizinho(arvore, 'a', 'direita')).toBe('c');
  });
});
