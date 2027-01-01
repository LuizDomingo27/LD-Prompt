/** Guarda no log as falhas inesperadas da tela. */

import { ehErroApi, type Backend } from './portas';

/** As falhas que vieram do Rust ele mesmo já registrou. */
export function registrarFalha(backend: Pick<Backend, 'registrarFalha'>, erro: unknown): void {
  if (ehErroApi(erro)) return;
  const detalhe = erro instanceof Error ? (erro.stack ?? erro.message) : String(erro);
  // Se nem o registro funcionar, não há outro lugar para avisar.
  backend.registrarFalha(detalhe).catch(() => undefined);
}
