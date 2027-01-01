/** Limpa o texto colado e diz se ele executaria comandos sozinho. */

export interface Colagem {
  readonly texto: string;
  readonly linhas: number;
  /** Tem quebra de linha: num shell sem colagem protegida, o comando roda na hora. */
  readonly executaSozinha: boolean;
}

/** Caracteres de controle, menos tabulação e quebras de linha. */
// eslint-disable-next-line no-control-regex -- é justamente o que precisa ser removido
const CONTROLES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const QUEBRA = /\r\n|\r|\n/;

export function prepararColagem(original: string): Colagem {
  const texto = original.replace(CONTROLES, '');
  const partes = texto.split(QUEBRA);
  const preenchidas = partes.at(-1) === '' ? partes.slice(0, -1) : partes;
  return { texto, linhas: preenchidas.length, executaSozinha: partes.length > 1 };
}
