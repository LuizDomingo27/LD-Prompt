/**
 * Teclas que a sequência comum de um terminal não distingue, como `Shift+Enter` e `Enter`.
 *
 * O console do Windows pede ao terminal o formato próprio dele (`win32-input-mode`), que leva a
 * tecla inteira: `ESC [ tecla ; 0 ; caractere ; pressionada ; modificadores ; vezes _`. Só as
 * combinações daqui usam esse formato; as outras seguem como em qualquer terminal.
 */

const SHIFT = 16;
const CTRL = 8;
const ALT = 2;

/** O teclado ainda está compondo a letra, ou a tecla não tem código. */
const SEM_CODIGO = new Set([0, 229]);
const LETRA = /^[a-z]$/i;
/** Os símbolos que com Ctrl viram caracteres de controle. */
const CONTROLES: Readonly<Record<string, number>> = { '[': 27, '\\': 28, ']': 29, '^': 30, _: 31 };
const ENTER = 13;
const ENTER_COM_CTRL = 10;
const ESPACO = 32;

/** Sequência da tecla pressionada e solta, ou `undefined` quando a comum já serve. */
export function sequenciaDoWindows(evento: KeyboardEvent): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- é o código de tecla do Windows
  const codigo = evento.keyCode;
  if (SEM_CODIGO.has(codigo) || evento.getModifierState('AltGraph')) return undefined;
  if (!precisaIrInteira(evento)) return undefined;
  const modificadores =
    (evento.shiftKey ? SHIFT : 0) + (evento.ctrlKey ? CTRL : 0) + (evento.altKey ? ALT : 0);
  const tecla = (pressionada: 0 | 1) =>
    `\u001b[${codigo};0;${caractere(evento)};${pressionada};${modificadores};1_`;
  return tecla(1) + tecla(0);
}

function precisaIrInteira({ key, ctrlKey, altKey, shiftKey }: KeyboardEvent): boolean {
  if (key === 'Enter') return ctrlKey || shiftKey;
  if (!ctrlKey) return false;
  if (LETRA.test(key)) return altKey || shiftKey;
  return key === 'Tab' || key.length === 1;
}

/** O caractere que o Windows associa à combinação; zero quando não há nenhum. */
function caractere({ key, ctrlKey, altKey, shiftKey }: KeyboardEvent): number {
  if (key === 'Enter') return caractereDoEnter(ctrlKey, shiftKey);
  if (altKey) return 0;
  if (key === ' ') return ESPACO;
  // Ctrl+A é 1, Ctrl+B é 2, e assim por diante.
  if (LETRA.test(key)) return key.toUpperCase().charCodeAt(0) - 64;
  return CONTROLES[key] ?? 0;
}

function caractereDoEnter(ctrl: boolean, shift: boolean): number {
  if (!ctrl) return ENTER;
  return shift ? 0 : ENTER_COM_CTRL;
}
