/** Servidores SSH da equipe. Senha não é pedida aqui: quem pergunta é o `ssh`, no terminal. */

import type { ServidorSsh } from '@/domain/contrato/ServidorSsh';
import { confirmar } from '../dialogo';
import { botao, criar } from '../dom';
import { grupo } from './campos';
import type { ContextoPreferencias } from './contexto';
import { formularioDeServidor, PORTA_PADRAO } from './formulario-servidor';

export function secaoServidores(contexto: ContextoPreferencias): HTMLElement {
  const raiz = criar('div');
  const mostrarLista = () => raiz.replaceChildren(lista(contexto, mostrarFormulario));
  const mostrarFormulario = (servidor?: ServidorSsh) => {
    raiz.replaceChildren(formularioDeServidor(contexto, servidor, mostrarLista));
    raiz.querySelector('input')?.focus();
  };
  mostrarLista();
  return raiz;
}

function lista(
  { gestor, redesenhar, aoMudarServidores }: ContextoPreferencias,
  editar: (servidor?: ServidorSsh) => void,
): HTMLElement {
  const { servidores } = gestor.atual;
  const remover = async (servidor: ServidorSsh) => {
    const pergunta = { titulo: `Remover "${servidor.nome}"?`, acao: 'Remover', perigosa: true };
    if (!(await confirmar(pergunta))) return;
    gestor.alterar((rascunho) => {
      rascunho.servidores = rascunho.servidores.filter(({ id }) => id !== servidor.id);
    });
    aoMudarServidores();
    redesenhar();
  };
  const itens = servidores.map((servidor) => linhaDeServidor(servidor, editar, remover));
  const vazio = criar('p', {
    classe: 'vazio',
    texto: 'Nenhum servidor ainda. Os que você adicionar aparecem na lista de novas abas.',
  });
  const adicionar = () => editar();
  return criar(
    'div',
    {},
    grupo('Servidores', ...(itens.length > 0 ? itens : [vazio])),
    criar(
      'div',
      { classe: 'grupo-acoes' },
      botao('Adicionar servidor', adicionar, 'botao botao-principal'),
    ),
  );
}

function linhaDeServidor(
  servidor: ServidorSsh,
  editar: (servidor: ServidorSsh) => void,
  remover: (servidor: ServidorSsh) => Promise<void>,
): HTMLElement {
  const porta = servidor.porta === PORTA_PADRAO ? '' : `:${servidor.porta}`;
  const textos = criar(
    'div',
    { classe: 'linha-textos' },
    criar('span', { classe: 'linha-rotulo', texto: servidor.nome }),
    criar('span', {
      classe: 'linha-explicacao',
      texto: `${servidor.usuario}@${servidor.host}${porta}`,
    }),
  );
  const acao = (texto: string, executar: () => void) => {
    const elemento = botao(texto, executar);
    elemento.setAttribute('aria-label', `${texto} ${servidor.nome}`);
    return elemento;
  };
  return criar(
    'div',
    { classe: 'linha' },
    textos,
    acao('Editar', () => editar(servidor)),
    acao('Remover', () => void remover(servidor)),
  );
}
