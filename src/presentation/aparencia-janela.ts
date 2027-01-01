/** Passa as cores do tema para o CSS da janela. */

import type { Tema } from '@/domain/contrato/Tema';
import { corComOpacidade, destaqueLegivel, ehClaro } from '@/domain/temas';

const AZUL_INTENSO = 12;
const VERMELHO = 1;

export function pintarJanela(tema: Tema, opacidade: number): void {
  const { dataset, style } = document.documentElement;
  dataset['tom'] = ehClaro(tema) ? 'claro' : 'escuro';
  const realce = tema.cores[AZUL_INTENSO] ?? tema.texto;
  const destaque = destaqueLegivel(realce);
  const perigo = destaqueLegivel(tema.cores[VERMELHO] ?? tema.texto);
  const cores = {
    '--fundo': tema.fundo,
    '--texto': tema.texto,
    '--realce': realce,
    '--destaque': destaque.fundo,
    '--sobre-destaque': destaque.texto,
    '--perigo': perigo.fundo,
    '--sobre-perigo': perigo.texto,
    '--fundo-janela': corComOpacidade(tema.fundo, opacidade),
  };
  for (const [nome, valor] of Object.entries(cores)) style.setProperty(nome, valor);
}
