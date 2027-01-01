/** Abas abertas e os painéis de cada uma. */

import {
  ajustarProporcao,
  dividir,
  novoPainel,
  paineis,
  remover,
  vizinho,
  type Direcao,
  type No,
  type Sentido,
} from '@/domain/arvore-paineis';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { Backend, EstiloEmulador, FabricaEmulador } from '@/services/portas';
import { desenharArvore } from './arvore-tela';
import { BarraAbas } from './barra-abas';
import { criar } from './dom';
import { Painel, type RecursosPainel } from './painel';

interface Aba {
  readonly id: string;
  readonly elemento: HTMLElement;
  readonly paineis: Map<string, Painel>;
  arvore: No;
  ativo: Painel;
  nome: string | undefined;
}

export interface EventosArea {
  readonly aoMudarTitulo: (titulo: string) => void;
  /** Não sobrou nenhuma aba. */
  readonly aoEsvaziar: () => void;
  readonly aoPedirNome: () => void;
  /** Abrir o perfil padrão no lugar de um painel que não pôde abrir. */
  readonly aoPedirPadrao: (dispensar: () => void) => void;
  readonly aoColar: (texto: string) => void;
  readonly aoTrocarPainel: () => void;
  readonly aoSelecionar: (texto: string) => void;
  readonly aoAbrirLink: (url: string) => void;
  readonly aoPedirMenu: (posicao: { x: number; y: number }) => void;
}

export interface OpcoesArea {
  readonly backend: Backend;
  readonly criarEmulador: FabricaEmulador;
  readonly estilo: () => EstiloEmulador;
  readonly eventos: EventosArea;
}

const INTERVALO_TITULOS = 50;

export class AreaTerminal {
  readonly elemento = criar('div', { classe: 'area-terminal' });
  readonly barra: BarraAbas;
  private readonly abas: Aba[] = [];
  private readonly recursos: RecursosPainel;
  private ativa: Aba | undefined;
  private contador = 0;
  private esperaTitulos: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly opcoes: OpcoesArea) {
    const { eventos, backend, criarEmulador } = opcoes;
    this.barra = new BarraAbas({
      aoEscolher: (id) => this.ativar(this.abas.find((aba) => aba.id === id)),
      aoFechar: (id) => this.fecharAba(this.abas.find((aba) => aba.id === id)),
      aoRenomear: eventos.aoPedirNome,
    });
    this.recursos = {
      backend,
      criarEmulador,
      eventos: {
        aoFocar: (painel) => this.aoFocar(painel),
        aoMudarTitulo: () => this.agendarTitulos(),
        aoPedirFechamento: (painel) => this.retirar(painel),
        aoPedirPadrao: (painel) => eventos.aoPedirPadrao(() => this.retirar(painel)),
        aoColar: eventos.aoColar,
        aoSelecionar: eventos.aoSelecionar,
        aoAbrirLink: eventos.aoAbrirLink,
        aoPedirMenu: (painel, posicao) => {
          this.aoFocar(painel);
          eventos.aoPedirMenu(posicao);
        },
      },
    };
  }

  get painel(): Painel | undefined {
    return this.ativa?.ativo;
  }

  get titulo(): string {
    return this.ativa ? tituloDaAba(this.ativa) : '';
  }

  /** Painéis com um shell rodando, em todas as abas. */
  get sessoesAtivas(): number {
    return this.todosOsPaineis().filter((painel) => painel.ativo).length;
  }

  novaAba(perfil: ResumoPerfil): void {
    const painel = this.criarPainel(perfil);
    const aba: Aba = {
      id: this.novoId('aba'),
      elemento: criar('div', { classe: 'conteudo-aba' }),
      paineis: new Map([[painel.id, painel]]),
      arvore: novoPainel(painel.id),
      ativo: painel,
      nome: undefined,
    };
    this.abas.push(aba);
    this.elemento.append(aba.elemento);
    this.desenhar(aba);
    this.ativar(aba);
    painel.abrir();
    painel.focar();
  }

  dividir(direcao: Direcao): void {
    const aba = this.ativa;
    if (!aba) return;
    const painel = this.criarPainel(aba.ativo.perfil);
    const novos = { painel: painel.id, divisao: this.novoId('divisao') };
    aba.arvore = dividir(aba.arvore, aba.ativo.id, direcao, novos);
    aba.paineis.set(painel.id, painel);
    this.desenhar(aba);
    this.trocarPainel(aba, painel);
    painel.abrir();
    painel.focar();
  }

  fecharAba(aba = this.ativa): void {
    if (!aba) return;
    for (const painel of aba.paineis.values()) painel.fechar();
    const posicao = this.abas.indexOf(aba);
    this.abas.splice(posicao, 1);
    aba.elemento.remove();
    if (this.abas.length === 0) {
      this.ativa = undefined;
      this.opcoes.eventos.aoEsvaziar();
    } else if (aba === this.ativa) {
      this.ativar(this.abas[Math.min(posicao, this.abas.length - 1)]);
    } else {
      this.atualizarTitulos();
    }
  }

  fecharPainel(): void {
    if (this.painel) this.retirar(this.painel);
  }

  irParaAba(posicao: number): void {
    this.ativar(this.abas[posicao]);
  }

  avancarAba(passo: number): void {
    if (!this.ativa) return;
    const total = this.abas.length;
    this.ativar(this.abas[(this.abas.indexOf(this.ativa) + passo + total) % total]);
  }

  irParaPainel(sentido: Sentido): void {
    const aba = this.ativa;
    if (!aba) return;
    const destino = aba.paineis.get(vizinho(aba.arvore, aba.ativo.id, sentido) ?? '');
    if (!destino) return;
    this.trocarPainel(aba, destino);
    destino.focar();
  }

  /** Passa a usar o painel que contém o elemento. Fora dos painéis, nada muda. */
  escolherPainelDe(elemento: Element | null): void {
    const painel = this.todosOsPaineis().find((candidato) => candidato.elemento.contains(elemento));
    if (painel) this.aoFocar(painel);
  }

  /** Nome vazio devolve o título ao shell. */
  renomear(nome: string): void {
    if (!this.ativa) return;
    this.ativa.nome = nome.trim() || undefined;
    this.atualizarTitulos();
  }

  aplicarEstilo(): void {
    const estilo = this.opcoes.estilo();
    for (const painel of this.todosOsPaineis()) painel.emulador.aplicarEstilo(estilo);
    this.atualizarTitulos();
  }

  private todosOsPaineis(): Painel[] {
    return this.abas.flatMap((aba) => [...aba.paineis.values()]);
  }

  private criarPainel(perfil: ResumoPerfil): Painel {
    return new Painel(this.novoId('painel'), perfil, this.opcoes.estilo(), this.recursos);
  }

  private retirar(painel: Painel): void {
    const aba = this.abas.find((candidata) => candidata.paineis.has(painel.id));
    if (!aba) return;
    const arvore = remover(aba.arvore, painel.id);
    if (!arvore) {
      this.fecharAba(aba);
      return;
    }
    // Redesenhar move os painéis na página, e quem estava com o foco o perde.
    const tinhaFoco = aba.elemento.contains(document.activeElement);
    painel.fechar();
    aba.paineis.delete(painel.id);
    aba.arvore = arvore;
    this.desenhar(aba);
    const sucessor = aba.paineis.get(paineis(arvore)[0] ?? '');
    if (aba.ativo === painel && sucessor) this.trocarPainel(aba, sucessor);
    if (aba === this.ativa && tinhaFoco) aba.ativo.focar();
  }

  private ativar(aba: Aba | undefined): void {
    if (!aba) return;
    this.ativa = aba;
    for (const outra of this.abas) outra.elemento.hidden = outra !== aba;
    this.opcoes.eventos.aoTrocarPainel();
    this.atualizarTitulos();
    aba.ativo.emulador.ajustarAoEspaco();
    aba.ativo.focar();
  }

  private aoFocar(painel: Painel): void {
    if (this.ativa?.paineis.has(painel.id)) this.trocarPainel(this.ativa, painel);
  }

  private trocarPainel(aba: Aba, painel: Painel): void {
    const mudou = aba.ativo !== painel;
    aba.ativo = painel;
    for (const outro of aba.paineis.values()) {
      outro.elemento.toggleAttribute('data-ativo', outro === painel);
    }
    if (mudou) {
      this.opcoes.eventos.aoTrocarPainel();
      this.atualizarTitulos();
    }
  }

  private desenhar(aba: Aba): void {
    const arvore = desenharArvore(aba.arvore, {
      painel: (id) => aba.paineis.get(id)?.elemento ?? criar('div'),
      aoAjustar: (divisao, proporcao) => {
        aba.arvore = ajustarProporcao(aba.arvore, divisao, proporcao);
      },
    });
    aba.elemento.replaceChildren(arvore);
    aba.elemento.toggleAttribute('data-dividida', aba.paineis.size > 1);
    this.trocarPainel(aba, aba.ativo);
  }

  /** O CMD troca o título a cada comando: em um laço, são milhares de trocas por segundo. */
  private agendarTitulos(): void {
    this.esperaTitulos ??= setTimeout(() => {
      this.esperaTitulos = undefined;
      this.atualizarTitulos();
    }, INTERVALO_TITULOS);
  }

  private atualizarTitulos(): void {
    const resumos = this.abas.map((aba) => ({
      id: aba.id,
      titulo: tituloDaAba(aba),
      tipo: aba.ativo.perfil.tipo,
    }));
    const { ocultarAbaUnica } = this.opcoes.estilo().aparencia;
    this.barra.atualizar(resumos, this.ativa?.id, ocultarAbaUnica);
    this.opcoes.eventos.aoMudarTitulo(this.titulo);
  }

  private novoId(prefixo: string): string {
    this.contador += 1;
    return `${prefixo}-${this.contador}`;
  }
}

function tituloDaAba(aba: Aba): string {
  return aba.nome ?? aba.ativo.titulo;
}
