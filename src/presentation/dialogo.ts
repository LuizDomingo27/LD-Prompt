/** Perguntas que interrompem o usuário: confirmar e pedir um texto. */

import { criar, idUnico } from './dom';

interface Pergunta {
  readonly titulo: string;
  readonly acao: string;
  /** A ação apaga ou encerra algo. */
  readonly perigosa?: boolean;
}

const CONFIRMADO = 'confirmado';

/** `true` quando o usuário confirma; Esc, clique fora e Cancelar devolvem `false`. */
export async function confirmar(pergunta: Pergunta, ...conteudo: Node[]): Promise<boolean> {
  return (await perguntar(pergunta, conteudo)) === CONFIRMADO;
}

/** Texto digitado, ou `undefined` se o usuário desistir. */
export async function pedirTexto(
  pergunta: Pergunta,
  campo: { rotulo: string; valor: string; maximo: number },
): Promise<string | undefined> {
  const entrada = criar('input', {
    classe: 'campo-texto',
    atributos: {
      type: 'text',
      value: campo.valor,
      maxlength: campo.maximo,
      'aria-label': campo.rotulo,
      autocomplete: 'off',
      spellcheck: 'false',
    },
  });
  const resposta = perguntar(pergunta, [entrada]);
  entrada.select();
  return (await resposta) === CONFIRMADO ? entrada.value : undefined;
}

/** Abre a pergunta e espera: `CONFIRMADO` ou vazio. Ao fechar, o foco volta para onde estava. */
function perguntar(pergunta: Pergunta, conteudo: Node[]): Promise<string> {
  const id = idUnico('titulo-dialogo');
  const foco = document.activeElement;
  return new Promise((resolver) => {
    const fechar = (resposta = '') => dialogo.close(resposta);
    const aoFechar = () => {
      dialogo.remove();
      if (foco instanceof HTMLElement) foco.focus();
      resolver(dialogo.returnValue);
    };
    const dialogo: HTMLDialogElement = criar(
      'dialog',
      {
        classe: 'dialogo',
        atributos: { 'aria-labelledby': id },
        ao: {
          pointerdown: (evento) => {
            if (evento.target === dialogo) fechar();
          },
          submit: (evento) => {
            evento.preventDefault();
            fechar(CONFIRMADO);
          },
          close: aoFechar,
        },
      },
      criar(
        'form',
        {},
        criar('h2', { texto: pergunta.titulo, atributos: { id } }),
        ...conteudo,
        criarAcoes(pergunta, fechar),
      ),
    );
    document.body.append(dialogo);
    dialogo.showModal();
  });
}

function criarAcoes({ acao, perigosa }: Pergunta, desistir: () => void): HTMLElement {
  return criar(
    'div',
    { classe: 'dialogo-acoes' },
    criar('button', {
      classe: 'botao',
      texto: 'Cancelar',
      atributos: { type: 'button' },
      ao: { click: () => desistir() },
    }),
    criar('button', {
      classe: perigosa ? 'botao botao-perigo' : 'botao botao-principal',
      texto: acao,
      atributos: { type: 'submit', autofocus: true },
    }),
  );
}
