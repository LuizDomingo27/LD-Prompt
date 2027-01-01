/** Decide o que fazer com o painel quando o programa dele termina. */

import type { TipoPerfil } from './contrato/TipoPerfil';

export interface Encerramento {
  readonly codigo: number;
  readonly tipo: TipoPerfil;
  readonly duracaoMs: number;
  /** O usuário chegou a usar o shell. */
  readonly digitou: boolean;
}

/** Abaixo disso, um código de erro indica que o shell nem chegou a abrir. */
const ABERTURA_MS = 5_000;
/** O `ssh` usa este código para falha dele. Os outros são do último comando no servidor. */
const FALHA_DO_SSH = 255;

/** `true` quando há uma mensagem de erro na tela que o usuário precisa ler. */
export function deveManterPainel({ codigo, tipo, duracaoMs, digitou }: Encerramento): boolean {
  if (codigo === 0) return false;
  if (tipo === 'ssh' && codigo === FALHA_DO_SSH) return true;
  return !digitou || duracaoMs < ABERTURA_MS;
}
