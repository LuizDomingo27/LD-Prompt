/** Criação de elementos sem HTML em texto: nada que venha do shell é interpretado como página. */

type Ouvintes = {
  [Evento in keyof HTMLElementEventMap]?: (evento: HTMLElementEventMap[Evento]) => void;
};

export interface Propriedades {
  readonly classe?: string;
  readonly texto?: string;
  readonly atributos?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly ao?: Ouvintes;
}

export type Filho = Node | string | undefined;

export function criar<Nome extends keyof HTMLElementTagNameMap>(
  nome: Nome,
  propriedades: Propriedades = {},
  ...filhos: Filho[]
): HTMLElementTagNameMap[Nome] {
  const elemento = document.createElement(nome);
  const { classe, texto, atributos = {}, ao = {} } = propriedades;
  if (classe !== undefined) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  for (const [atributo, valor] of Object.entries(atributos)) definir(elemento, atributo, valor);
  for (const [evento, ouvinte] of Object.entries(ao)) {
    elemento.addEventListener(evento, ouvinte as EventListener);
  }
  elemento.append(...filhos.filter((filho) => filho !== undefined));
  return elemento;
}

/** `true` cria o atributo vazio; `false` e `undefined` o removem. */
function definir(elemento: HTMLElement, atributo: string, valor?: string | number | boolean) {
  if (valor === undefined || valor === false) elemento.removeAttribute(atributo);
  else elemento.setAttribute(atributo, valor === true ? '' : String(valor));
}

let proximoId = 0;

/** Identificador único na página, para ligar rótulo e campo. */
export function idUnico(prefixo: string): string {
  proximoId += 1;
  return `${prefixo}-${proximoId}`;
}

/** Foca o item `passo` posições adiante, dando a volta no fim da lista. */
export function focarVizinho(itens: readonly HTMLElement[], passo: number): void {
  if (itens.length === 0) return;
  const atual = itens.findIndex((item) => item === document.activeElement);
  const partida = atual === -1 && passo < 0 ? 0 : atual;
  itens[(partida + passo + itens.length) % itens.length]?.focus();
}

export function botao(texto: string, acao: () => void, classe = 'botao'): HTMLButtonElement {
  return criar('button', { classe, texto, atributos: { type: 'button' }, ao: { click: acao } });
}
