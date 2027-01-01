/** Janela de preferências: seções à esquerda, controles à direita, efeito imediato. */

import { criar, focarVizinho, idUnico } from '../dom';
import { botaoDeIcone } from '../icones';
import type { ContextoPreferencias, Secao } from './contexto';
import { secaoAparencia } from './secao-aparencia';
import { secaoAtalhos } from './secao-atalhos';
import { secaoServidores } from './secao-servidores';
import { secaoTerminal } from './secao-terminal';

const SECOES = {
  Aparência: secaoAparencia,
  Terminal: secaoTerminal,
  Atalhos: secaoAtalhos,
  'Servidores SSH': secaoServidores,
} as const satisfies Record<string, Secao>;

export type NomeSecao = keyof typeof SECOES;

const PASSOS: Partial<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

export type DadosPreferencias = Omit<ContextoPreferencias, 'redesenhar'>;

export function abrirPreferencias(
  dados: DadosPreferencias,
  aoFechar: () => void,
  inicial: NomeSecao = 'Aparência',
): void {
  new JanelaPreferencias(dados, aoFechar).abrir(inicial);
}

class JanelaPreferencias {
  private readonly idConteudo = idUnico('conteudo-preferencias');
  private readonly idTitulo = idUnico('titulo-preferencias');
  private readonly conteudo = criar('div', {
    classe: 'preferencias-conteudo',
    atributos: { id: this.idConteudo, role: 'tabpanel', tabindex: -1 },
  });
  private readonly abas = new Map<NomeSecao, HTMLElement>();
  private readonly dialogo: HTMLDialogElement;
  private readonly pararDeOuvir: () => void;
  private secao: NomeSecao = 'Aparência';

  constructor(
    private readonly dados: DadosPreferencias,
    aoFechar: () => void,
  ) {
    for (const nome of Object.keys(SECOES) as NomeSecao[]) this.abas.set(nome, this.criarAba(nome));
    this.dialogo = criar(
      'dialog',
      {
        classe: 'dialogo preferencias',
        atributos: { 'aria-labelledby': this.idTitulo },
        ao: {
          pointerdown: (evento) => {
            if (evento.target === this.dialogo) this.dialogo.close();
          },
          close: (evento) => {
            // O `close` de uma pergunta aberta aqui dentro não fecha as preferências.
            if (evento.target !== this.dialogo) return;
            this.pararDeOuvir();
            this.dialogo.remove();
            aoFechar();
          },
        },
      },
      this.criarTopo(),
      this.criarCorpo(),
    );
    this.pararDeOuvir = dados.gestor.assinar((_novas, origem) => {
      // Um cadastro em andamento não se perde por uma mudança vinda de outra janela.
      if (origem === 'fora' && !this.conteudo.querySelector('form')) this.desenhar();
    });
  }

  abrir(secao: NomeSecao): void {
    this.mostrar(secao);
    document.body.append(this.dialogo);
    this.dialogo.showModal();
    this.abas.get(secao)?.focus();
  }

  private mostrar(nome: NomeSecao): void {
    for (const [outra, aba] of this.abas) {
      aba.setAttribute('aria-selected', String(outra === nome));
      aba.tabIndex = outra === nome ? 0 : -1;
    }
    this.conteudo.setAttribute('aria-label', nome);
    this.secao = nome;
    this.desenhar();
    this.conteudo.scrollTop = 0;
  }

  private desenhar(): void {
    const { scrollTop } = this.conteudo;
    const redesenhar = () => this.desenhar();
    this.conteudo.replaceChildren(SECOES[this.secao]({ ...this.dados, redesenhar }));
    this.conteudo.scrollTop = scrollTop;
  }

  private criarAba(nome: NomeSecao): HTMLElement {
    return criar('button', {
      classe: 'preferencias-aba',
      texto: nome,
      atributos: { type: 'button', role: 'tab', 'aria-controls': this.idConteudo },
      ao: {
        click: () => this.mostrar(nome),
        keydown: (evento) => {
          const passo = PASSOS[evento.key];
          if (passo === undefined) return;
          evento.preventDefault();
          focarVizinho([...this.abas.values()], passo);
        },
      },
    });
  }

  private criarTopo(): HTMLElement {
    const fechar = botaoDeIcone('Fechar preferências', 'fechar', () => this.dialogo.close());
    const titulo = criar('h2', { texto: 'Preferências', atributos: { id: this.idTitulo } });
    return criar('header', { classe: 'preferencias-topo' }, titulo, fechar);
  }

  private criarCorpo(): HTMLElement {
    const atributos = { role: 'tablist', 'aria-label': 'Seções' };
    const lista = criar('div', { classe: 'preferencias-abas', atributos }, ...this.abas.values());
    return criar('div', { classe: 'preferencias-corpo' }, lista, this.conteudo);
  }
}
