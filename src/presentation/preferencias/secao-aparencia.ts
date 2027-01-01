/** Tema, fonte, cursor e janela. */

import type { Aparencia } from '@/domain/contrato/Aparencia';
import type { FormatoCursor } from '@/domain/contrato/FormatoCursor';
import type { Tema } from '@/domain/contrato/Tema';
import { copiarTema, TEMAS_DE_FABRICA } from '@/domain/temas';
import { botao, criar } from '../dom';
import { contador, deslizante, grupo, interruptor, linha, segmentos, seletor } from './campos';
import type { ContextoPreferencias } from './contexto';
import { editorDeTema } from './editor-tema';

/** As mesmas faixas que o Rust confere ao salvar. */
export const FAIXA_FONTE = { minimo: 8, maximo: 40, passo: 1 } as const;
const FAIXA_LINHA = { minimo: 100, maximo: 200, passo: 5 } as const;
const FAIXA_OPACIDADE = { minimo: 30, maximo: 100, passo: 1 } as const;

const CURSORES: readonly { valor: FormatoCursor; rotulo: string }[] = [
  { valor: 'bloco', rotulo: 'Bloco' },
  { valor: 'barra', rotulo: 'Barra' },
  { valor: 'sublinhado', rotulo: 'Sublinhado' },
];

type Mudar = <Campo extends keyof Aparencia>(campo: Campo) => (valor: Aparencia[Campo]) => void;

export function secaoAparencia(contexto: ContextoPreferencias): HTMLElement {
  const { gestor, fontes } = contexto;
  const { aparencia } = gestor.atual;
  const mudar: Mudar = (campo) => (valor) => {
    gestor.alterar((rascunho) => {
      rascunho.aparencia[campo] = valor;
    });
  };
  return criar(
    'div',
    {},
    grupoTemas(contexto),
    grupoTexto(aparencia, [...new Set([aparencia.fonte, ...fontes])], mudar),
    grupoCursor(aparencia, mudar),
    grupoJanela(aparencia, mudar),
  );
}

function grupoTexto(aparencia: Aparencia, fontes: string[], mudar: Mudar): HTMLElement {
  const opcoes = fontes.map((fonte) => ({ valor: fonte, rotulo: fonte }));
  const tamanho = { ...FAIXA_FONTE, valor: aparencia.tamanhoFonte };
  const altura = { ...FAIXA_LINHA, valor: aparencia.alturaLinha };
  return grupo(
    'Texto',
    linha('Fonte', seletor('Fonte', opcoes, aparencia.fonte, mudar('fonte'))),
    linha('Tamanho', contador('tamanho da fonte', tamanho, mudar('tamanhoFonte'))),
    linha('Altura da linha', deslizante('Altura da linha', altura, mudar('alturaLinha'))),
  );
}

function grupoCursor(aparencia: Aparencia, mudar: Mudar): HTMLElement {
  const formato = segmentos('Formato do cursor', CURSORES, aparencia.cursor, (valor) =>
    mudar('cursor')(valor as FormatoCursor),
  );
  const piscar = interruptor('Cursor piscante', aparencia.cursorPiscante, mudar('cursorPiscante'));
  return grupo('Cursor', linha('Formato', formato), linha('Piscar', piscar));
}

function grupoJanela(aparencia: Aparencia, mudar: Mudar): HTMLElement {
  const opacidade = { ...FAIXA_OPACIDADE, valor: aparencia.opacidade };
  const esconder = 'Esconder a barra com uma aba só';
  return grupo(
    'Janela',
    linha('Opacidade', deslizante('Opacidade da janela', opacidade, mudar('opacidade'))),
    linha(esconder, interruptor(esconder, aparencia.ocultarAbaUnica, mudar('ocultarAbaUnica'))),
  );
}

function grupoTemas(contexto: ContextoPreferencias): HTMLElement {
  const { gestor, redesenhar } = contexto;
  const { aparencia, temas } = gestor.atual;
  const todos = [...TEMAS_DE_FABRICA, ...temas];
  const escolhido = todos.find((tema) => tema.id === aparencia.temaId) ?? todos[0];
  const proprio = temas.find((tema) => tema.id === aparencia.temaId);

  const cartoes = todos.map((tema) =>
    cartaoDeTema(tema, tema.id === escolhido?.id, () => {
      gestor.alterar((rascunho) => {
        rascunho.aparencia.temaId = tema.id;
      });
      redesenhar();
    }),
  );
  const criarTema = () => {
    if (!escolhido) return;
    const novo = copiarTema(escolhido, crypto.randomUUID());
    gestor.alterar((rascunho) => {
      rascunho.temas.push(novo);
      rascunho.aparencia.temaId = novo.id;
    });
    redesenhar();
  };
  const sistema = interruptor('Acompanhar o sistema', aparencia.acompanharSistema, (ligado) => {
    gestor.alterar((rascunho) => {
      rascunho.aparencia.acompanharSistema = ligado;
    });
    redesenhar();
  });

  const atributos = {
    role: 'radiogroup',
    'aria-label': 'Tema',
    'data-inativo': aparencia.acompanharSistema,
  };
  return grupo(
    'Tema',
    linha('Acompanhar o sistema', sistema, 'Kali Light de dia, Kali Dark no modo escuro.'),
    criar('div', { classe: 'temas', atributos }, ...cartoes),
    criar('div', { classe: 'grupo-acoes' }, botao('Criar tema a partir deste', criarTema)),
    proprio && !aparencia.acompanharSistema ? editorDeTema(proprio, contexto) : undefined,
  );
}

function cartaoDeTema(tema: Tema, escolhido: boolean, aoEscolher: () => void): HTMLElement {
  const campo = criar('input', {
    atributos: { type: 'radio', name: 'tema', checked: escolhido },
    ao: { change: aoEscolher },
  });
  return criar(
    'label',
    { classe: 'cartao-tema' },
    campo,
    previa(tema),
    criar('span', { classe: 'cartao-nome', texto: tema.nome }),
  );
}

/** Um prompt em miniatura com as cores do tema. */
function previa(tema: Tema): HTMLElement {
  const trecho = (texto: string, cor: string | undefined) => {
    const elemento = criar('span', { texto });
    elemento.style.color = cor ?? tema.texto;
    return elemento;
  };
  const [, vermelho, verde, amarelo, azul] = tema.cores;
  const quadro = criar(
    'div',
    { classe: 'previa', atributos: { 'aria-hidden': 'true' } },
    criar(
      'div',
      {},
      trecho('┌──(', verde),
      trecho('ld㉿kali', azul),
      trecho(')-[', verde),
      trecho('~', tema.texto),
      trecho(']', verde),
    ),
    criar('div', {}, trecho('└─', verde), trecho('$', azul), trecho(' ls', tema.texto)),
    criar('div', {}, trecho('src ', azul), trecho('run ', vermelho), trecho('log', amarelo)),
  );
  quadro.style.background = tema.fundo;
  return quadro;
}
