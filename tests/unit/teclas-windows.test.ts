import { describe, expect, it } from 'vitest';
import { sequenciaDoWindows } from '@/domain/teclas-windows';

const ESC = String.fromCharCode(27);

/** `combinação` no formato `Ctrl+Shift+x`, com o código de tecla do Windows. */
function sequencia(combinacao: string, keyCode: number, extra: KeyboardEventInit = {}) {
  const partes = combinacao.split('+');
  const evento = new KeyboardEvent('keydown', {
    key: partes.at(-1) === 'Espaço' ? ' ' : partes.at(-1)!,
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- é o código de tecla do Windows
    keyCode,
    ctrlKey: partes.includes('Ctrl'),
    altKey: partes.includes('Alt'),
    shiftKey: partes.includes('Shift'),
    ...extra,
  });
  return sequenciaDoWindows(evento)?.replaceAll(ESC, '');
}

describe('teclas no formato do Windows', () => {
  // Tecla; 0; caractere; pressionada ou solta; Shift = 16, Ctrl = 8, Alt = 2; uma vez.
  it.each([
    ['Shift+Enter', 13, '[13;0;13;1;16;1_[13;0;13;0;16;1_'],
    ['Ctrl+Enter', 13, '[13;0;10;1;8;1_[13;0;10;0;8;1_'],
    ['Ctrl+Shift+Enter', 13, '[13;0;0;1;24;1_[13;0;0;0;24;1_'],
    ['Ctrl+Tab', 9, '[9;0;0;1;8;1_[9;0;0;0;8;1_'],
    ['Ctrl+Espaço', 32, '[32;0;32;1;8;1_[32;0;32;0;8;1_'],
    ['Ctrl+Alt+k', 75, '[75;0;0;1;10;1_[75;0;0;0;10;1_'],
    ['Ctrl+Shift+K', 75, '[75;0;11;1;24;1_[75;0;11;0;24;1_'],
    ['Ctrl+3', 51, '[51;0;0;1;8;1_[51;0;0;0;8;1_'],
    ['Ctrl+ç', 186, '[186;0;0;1;8;1_[186;0;0;0;8;1_'],
  ])('%s', (combinacao, codigo, esperada) => {
    expect(sequencia(combinacao, codigo)).toBe(esperada);
  });

  it('o colchete vale pelo que está escrito na tecla, também no teclado ABNT2', () => {
    // No ABNT2, `]` tem o código que o xterm.js toma por `\`.
    expect(sequencia('Ctrl+]', 220)).toContain('[220;0;29;1;8;1_');
    expect(sequencia('Ctrl+[', 221)).toContain('[221;0;27;1;8;1_');
    expect(sequencia('Ctrl+\\', 226)).toContain('[226;0;28;1;8;1_');
  });

  it.each([
    ['Enter', 13],
    ['Alt+Enter', 13],
    ['Shift+Tab', 9],
    ['Tab', 9],
    ['a', 65],
    ['Shift+A', 65],
    ['Ctrl+c', 67],
    ['Alt+d', 68],
    ['Ctrl+ArrowLeft', 37],
    ['Ctrl+Backspace', 8],
    ['Ctrl+Control', 17],
  ])('%s continua com a sequência comum', (combinacao, codigo) => {
    expect(sequencia(combinacao, codigo)).toBeUndefined();
  });

  it('o AltGr escreve o símbolo da tecla, e não é Ctrl+Alt', () => {
    expect(sequencia('Ctrl+Alt+/', 81, { modifierAltGraph: true })).toBeUndefined();
  });

  it('não interfere no que o teclado ainda está compondo', () => {
    expect(sequencia('Ctrl+Enter', 229)).toBeUndefined();
  });
});
