/** Um painel: o terminal desenhado, a sessão do shell e a mensagem de quando ela termina. */

import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import { deveManterPainel, type Encerramento } from '@/domain/encerramento';
import {
  ehErroApi,
  mensagemDoErro,
  type Backend,
  type Emulador,
  type EstiloEmulador,
  type FabricaEmulador,
  type Tamanho,
} from '@/services/portas';
import { SessaoTerminal } from '@/services/sessao-terminal';
import { botao, criar } from './dom';

export interface EventosPainel {
  readonly aoFocar: (painel: Painel) => void;
  readonly aoMudarTitulo: (painel: Painel) => void;
  /** O shell terminou sem nada para ler, ou o usuário dispensou a mensagem. */
  readonly aoPedirFechamento: (painel: Painel) => void;
  /** O perfil deste painel não existe mais, e o usuário aceitou o padrão no lugar. */
  readonly aoPedirPadrao: (painel: Painel) => void;
  readonly aoColar: (texto: string) => void;
  readonly aoSelecionar: (texto: string) => void;
  readonly aoAbrirLink: (url: string) => void;
  readonly aoPedirMenu: (painel: Painel, posicao: { x: number; y: number }) => void;
}

export interface RecursosPainel {
  readonly backend: Backend;
  readonly criarEmulador: FabricaEmulador;
  readonly eventos: EventosPainel;
}

const MAXIMO_TITULO = 120;
// eslint-disable-next-line no-control-regex -- o título vem do shell e pode trazer controles
const CONTROLES = /[\u0000-\u001f\u007f-\u009f]/g;
/**
 * Um programa de tela cheia interrompido deixa o mouse capturado e a tela alternativa ligada.
 * Esta sequência desfaz isso antes de mostrar a mensagem de encerramento.
 */
const RESTAURAR_MODOS = '\u001b[?1049l\u001b[!p\u001b[?1000;1002;1003;1006;2004;9001l\r\n';

export class Painel {
  readonly emulador: Emulador;
  titulo: string;
  private readonly area = criar('div', { classe: 'painel-terminal' });
  private readonly fim = criar('div', {
    classe: 'painel-fim',
    atributos: { role: 'status', hidden: true },
  });
  readonly elemento: HTMLElement;
  private tamanho: Tamanho = { colunas: 80, linhas: 24 };
  private sessao: SessaoTerminal;

  constructor(
    readonly id: string,
    readonly perfil: ResumoPerfil,
    estilo: EstiloEmulador,
    private readonly recursos: RecursosPainel,
  ) {
    const { eventos } = recursos;
    this.titulo = perfil.nome;
    this.elemento = criar(
      'section',
      {
        classe: 'painel',
        atributos: { 'aria-label': perfil.nome },
        ao: {
          focusin: () => eventos.aoFocar(this),
          contextmenu: (evento) => {
            evento.preventDefault();
            eventos.aoPedirMenu(this, { x: evento.clientX, y: evento.clientY });
          },
        },
      },
      this.area,
      this.fim,
    );
    this.area.addEventListener('paste', (evento) => this.aoColar(evento), { capture: true });
    this.emulador = recursos.criarEmulador(estilo, {
      aoDigitar: (texto) => this.sessao.digitar(texto),
      aoRedimensionar: (tamanho) => {
        this.tamanho = tamanho;
        this.sessao.redimensionar(tamanho);
      },
      aoMudarTitulo: (titulo) => {
        this.titulo = titulo.replace(CONTROLES, '').slice(0, MAXIMO_TITULO) || perfil.nome;
        eventos.aoMudarTitulo(this);
      },
      aoSelecionar: eventos.aoSelecionar,
      aoAbrirLink: eventos.aoAbrirLink,
    });
    this.sessao = this.criarSessao();
  }

  get ativo(): boolean {
    return this.sessao.ativa;
  }

  /** Abre o shell. O painel já precisa estar na página, para o terminal medir o espaço. */
  abrir(): void {
    this.tamanho = this.emulador.montar(this.area);
    void this.sessao.abrir(this.perfil, this.tamanho);
  }

  focar(): void {
    const principal = this.fim.querySelector('button');
    if (this.fim.hidden || !principal) this.emulador.focar();
    else principal.focus();
  }

  fechar(): void {
    this.sessao.encerrar();
    this.emulador.descartar();
    this.elemento.remove();
  }

  private criarSessao(): SessaoTerminal {
    return new SessaoTerminal(this.recursos.backend, this.emulador, {
      aoTerminar: (fim) => this.aoTerminar(fim),
      aoFalhar: (erro) => this.aoFalhar(erro),
    });
  }

  /** Shift+Insert e o botão do meio do mouse colariam direto, sem passar pela conferência. */
  private aoColar(evento: ClipboardEvent): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.recursos.eventos.aoColar(evento.clipboardData?.getData('text/plain') ?? '');
  }

  private aoFalhar(erro: unknown): void {
    const perfilSumiu = ehErroApi(erro) && erro.codigo === 'perfilNaoEncontrado';
    const saida = perfilSumiu
      ? botao('Abrir o perfil padrão', () => this.recursos.eventos.aoPedirPadrao(this))
      : this.botaoDeReabrir();
    this.mostrarFim(mensagemDoErro(erro), saida);
  }

  private aoTerminar(fim: Encerramento): void {
    if (!deveManterPainel(fim)) {
      this.recursos.eventos.aoPedirFechamento(this);
      return;
    }
    this.emulador.escrever(RESTAURAR_MODOS);
    const oQue = fim.tipo === 'ssh' ? 'A conexão terminou' : 'O shell terminou com erro';
    this.mostrarFim(`${oQue} (código ${fim.codigo}).`, this.botaoDeReabrir());
  }

  private botaoDeReabrir(): HTMLElement {
    return botao('Reabrir', () => this.reabrir());
  }

  private mostrarFim(mensagem: string, principal: HTMLElement): void {
    const fechar = botao('Fechar', () => this.recursos.eventos.aoPedirFechamento(this));
    const tinhaFoco = this.elemento.contains(document.activeElement);
    this.fim.replaceChildren(criar('span', { texto: mensagem }), principal, fechar);
    this.fim.hidden = false;
    if (tinhaFoco) principal.focus();
  }

  private reabrir(): void {
    this.fim.hidden = true;
    this.fim.replaceChildren();
    // A sessão pode ter falhado sem terminar, e o fim dela fecharia o painel já reaberto.
    this.sessao.encerrar();
    this.sessao = this.criarSessao();
    void this.sessao.abrir(this.perfil, this.tamanho);
    this.emulador.focar();
  }
}
