/** Troca de atalhos: clique na combinação e pressione a nova. */

import {
  ACOES,
  conferirAtalho,
  descreverTeclas,
  LISTA_ACOES,
  teclasDaAcao,
  teclasDoEvento,
  type Acao,
} from '@/domain/atalhos';
import type { GestorConfiguracoes } from '@/services/gestor-configuracoes';
import { botao, criar } from '../dom';
import { grupo } from './campos';
import type { ContextoPreferencias } from './contexto';

const SEM_ATALHO = 'sem atalho';

export function secaoAtalhos(contexto: ContextoPreferencias): HTMLElement {
  const restaurar = () => {
    contexto.gestor.alterar((rascunho) => {
      rascunho.atalhos = {};
    });
    contexto.redesenhar();
  };
  return criar(
    'div',
    {},
    criar('p', {
      classe: 'orientacao',
      texto: 'Clique em uma combinação e pressione a nova. Backspace desliga, Esc desiste.',
    }),
    grupo(
      'Atalhos',
      ...LISTA_ACOES.map((acao) => new LinhaDeAtalho(acao, contexto.gestor).elemento),
    ),
    criar('div', { classe: 'grupo-acoes' }, botao('Restaurar atalhos', restaurar)),
  );
}

/** Botão que mostra a combinação de uma ação e grava a próxima que for pressionada. */
class LinhaDeAtalho {
  readonly elemento: HTMLElement;
  private readonly rotulo: string;
  private readonly erro = criar('span', { classe: 'linha-erro', atributos: { role: 'status' } });
  private readonly gravador = criar('button', {
    classe: 'gravador',
    atributos: { type: 'button' },
    ao: {
      click: () => this.comecar(),
      keydown: (evento) => this.gravar(evento),
      blur: () => this.mostrar(),
    },
  });

  constructor(
    private readonly acao: Acao,
    private readonly gestor: GestorConfiguracoes,
  ) {
    this.rotulo = ACOES[acao].rotulo;
    this.mostrar();
    const rotulo = criar('span', { classe: 'linha-rotulo', texto: this.rotulo });
    const textos = criar('div', { classe: 'linha-textos' }, rotulo, this.erro);
    this.elemento = criar('div', { classe: 'linha' }, textos, this.gravador);
  }

  private comecar(): void {
    this.gravador.dataset['gravando'] = '';
    this.gravador.textContent = 'Pressione as teclas';
  }

  private mostrar(): void {
    const teclas = teclasDaAcao(this.acao, this.gestor.atual.atalhos);
    this.erro.textContent = '';
    delete this.gravador.dataset['gravando'];
    this.gravador.setAttribute('aria-label', `${this.rotulo}: ${teclas || SEM_ATALHO}`);
    const partes = descreverTeclas(teclas).flatMap((tecla, posicao) => {
      const desenhada = criar('kbd', { texto: tecla });
      return posicao === 0 ? [desenhada] : ['+', desenhada];
    });
    this.gravador.replaceChildren(...(partes.length > 0 ? partes : [SEM_ATALHO]));
  }

  private gravar(evento: KeyboardEvent): void {
    if (!('gravando' in this.gravador.dataset) || evento.key === 'Tab') return;
    evento.preventDefault();
    evento.stopPropagation();
    if (evento.key === 'Escape') this.mostrar();
    else if (evento.key === 'Backspace') this.definir('');
    else this.conferir(teclasDoEvento(evento));
  }

  private conferir(teclas: string | undefined): void {
    if (teclas === undefined) return;
    const motivo = conferirAtalho(this.acao, teclas, this.gestor.atual.atalhos);
    if (motivo === undefined) this.definir(teclas);
    else this.erro.textContent = motivo;
  }

  private definir(teclas: string): void {
    this.gestor.alterar((rascunho) => {
      const outros = Object.entries(rascunho.atalhos).filter(([nome]) => nome !== this.acao);
      const igualAoOriginal = teclas === ACOES[this.acao].padrao;
      rascunho.atalhos = Object.fromEntries(
        igualAoOriginal ? outros : [...outros, [this.acao, teclas]],
      );
    });
    this.mostrar();
  }
}
