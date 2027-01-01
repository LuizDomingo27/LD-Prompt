/** Descobre quais fontes de largura fixa existem nesta máquina. */

const FONTE_DO_APLICATIVO = 'Fira Code';
const CONHECIDAS = [
  ...['Cascadia Code', 'Cascadia Mono', 'Consolas', 'Courier New', 'DejaVu Sans Mono'],
  ...['Hack', 'IBM Plex Mono', 'JetBrains Mono', 'Liberation Mono', 'Lucida Console'],
  ...['Noto Sans Mono', 'Roboto Mono', 'Source Code Pro', 'Ubuntu Mono'],
];
/** Letras de larguras bem diferentes entre fontes. */
const AMOSTRA = 'mmmmmmmmmmlliWQ@#0';
const RESERVAS = ['monospace', 'serif'];

/** Mede o texto em uma fonte CSS. */
export type Medidor = (fonte: string, texto: string) => number;

/** A fonte existe se muda a largura em relação à reserva que o navegador usaria. */
export function fontesInstaladas(medir: Medidor): string[] {
  const existe = (fonte: string) =>
    RESERVAS.some(
      (reserva) =>
        medir(`32px "${fonte}", ${reserva}`, AMOSTRA) !== medir(`32px ${reserva}`, AMOSTRA),
    );
  return [FONTE_DO_APLICATIVO, ...CONHECIDAS.filter(existe)];
}

export function medidorDoNavegador(): Medidor {
  const contexto = document.createElement('canvas').getContext('2d');
  return (fonte, texto) => {
    if (!contexto) return 0;
    contexto.font = fonte;
    return contexto.measureText(texto).width;
  };
}
