/** Controles das preferências. Cada um avisa a mudança na hora. */

import { criar, idUnico, type Filho } from '../dom';

export interface Opcao {
  readonly valor: string;
  readonly rotulo: string;
}

export interface Faixa {
  readonly minimo: number;
  readonly maximo: number;
  readonly passo: number;
  readonly valor: number;
}

export function grupo(titulo: string, ...conteudo: Filho[]): HTMLElement {
  const id = idUnico('grupo');
  return criar(
    'section',
    { classe: 'grupo', atributos: { 'aria-labelledby': id } },
    criar('h3', { texto: titulo, atributos: { id } }),
    criar('div', { classe: 'grupo-itens' }, ...conteudo),
  );
}

/** Rótulo e explicação à esquerda, controle à direita. */
export function linha(rotulo: string, controle: HTMLElement, explicacao?: string): HTMLElement {
  const textos = criar(
    'div',
    { classe: 'linha-textos' },
    criar('span', { classe: 'linha-rotulo', texto: rotulo }),
    explicacao ? criar('span', { classe: 'linha-explicacao', texto: explicacao }) : undefined,
  );
  return criar('div', { classe: 'linha' }, textos, controle);
}

export function interruptor(
  rotulo: string,
  ligado: boolean,
  aoMudar: (ligado: boolean) => void,
): HTMLElement {
  const botao: HTMLElement = criar(
    'button',
    {
      classe: 'interruptor',
      atributos: {
        type: 'button',
        role: 'switch',
        'aria-label': rotulo,
        'aria-checked': String(ligado),
      },
      ao: {
        click: () => {
          const novo = botao.getAttribute('aria-checked') !== 'true';
          botao.setAttribute('aria-checked', String(novo));
          aoMudar(novo);
        },
      },
    },
    criar('span', { classe: 'interruptor-pino' }),
  );
  return botao;
}

export function seletor(
  rotulo: string,
  opcoes: readonly Opcao[],
  valor: string,
  aoMudar: (valor: string) => void,
): HTMLSelectElement {
  const campo = criar(
    'select',
    {
      classe: 'seletor',
      atributos: { 'aria-label': rotulo },
      ao: {
        change: () => aoMudar(campo.value),
      },
    },
    ...opcoes.map((opcao) =>
      criar('option', { texto: opcao.rotulo, atributos: { value: opcao.valor } }),
    ),
  );
  campo.value = valor;
  return campo;
}

export function deslizante(
  rotulo: string,
  { minimo, maximo, passo, valor }: Faixa,
  aoMudar: (valor: number) => void,
): HTMLElement {
  const saida = criar('output', { classe: 'valor', texto: `${valor}%` });
  const campo = criar('input', {
    classe: 'deslizante',
    atributos: {
      type: 'range',
      min: minimo,
      max: maximo,
      step: passo,
      value: valor,
      'aria-label': rotulo,
    },
    ao: {
      input: () => {
        saida.textContent = `${campo.value}%`;
        aoMudar(campo.valueAsNumber);
      },
    },
  });
  return criar('div', { classe: 'deslizante-grupo' }, campo, saida);
}

/** Botões de menos e mais ao redor do valor. */
export function contador(
  nome: string,
  faixa: Faixa,
  aoMudar: (valor: number) => void,
): HTMLElement {
  let { valor } = faixa;
  const saida = criar('output', { classe: 'valor', texto: String(valor) });
  const mover = (passo: number) => () => {
    valor = Math.min(faixa.maximo, Math.max(faixa.minimo, valor + passo));
    saida.textContent = String(valor);
    aoMudar(valor);
  };
  const botao = (texto: string, rotulo: string, passo: number) =>
    criar('button', {
      classe: 'botao-contador',
      texto,
      atributos: { type: 'button', 'aria-label': `${rotulo} ${nome}` },
      ao: { click: mover(passo) },
    });
  return criar(
    'div',
    { classe: 'contador' },
    botao('−', 'Diminuir', -faixa.passo),
    saida,
    botao('+', 'Aumentar', faixa.passo),
  );
}

/** Escolha única entre poucas opções, lado a lado. */
export function segmentos(
  rotulo: string,
  opcoes: readonly Opcao[],
  valor: string,
  aoMudar: (valor: string) => void,
): HTMLElement {
  const nome = idUnico('segmentos');
  const itens = opcoes.map((opcao) =>
    criar(
      'label',
      { classe: 'segmento' },
      criar('input', {
        atributos: {
          type: 'radio',
          name: nome,
          value: opcao.valor,
          checked: opcao.valor === valor,
        },
        ao: {
          change: () => aoMudar(opcao.valor),
        },
      }),
      criar('span', { texto: opcao.rotulo }),
    ),
  );
  const atributos = { role: 'radiogroup', 'aria-label': rotulo };
  return criar('div', { classe: 'segmentos', atributos }, ...itens);
}
