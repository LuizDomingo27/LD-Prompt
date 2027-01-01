/** Liga um emulador (o desenho) a um shell aberto pelo Rust. */

import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { Encerramento } from '@/domain/encerramento';
import { FilaEscrita } from './fila-escrita';
import type { Backend, Emulador, MensagemSessao, Tamanho } from './portas';

/** Bytes desenhados por confirmação. Menor que `LIMITE_RETOMADA` do Rust, senão a saída pararia. */
export const LOTE_CONFIRMACAO = 16 * 1024;

export interface EventosSessao {
  aoTerminar(fim: Encerramento): void;
  aoFalhar(erro: unknown): void;
}

/** O emulador também "digita": responde às perguntas do shell com sequências que começam por ESC. */
const ESCAPE = '\u001b';

type Estado = 'nova' | 'abrindo' | 'ativa' | 'terminada';

export class SessaoTerminal {
  private estado: Estado = 'nova';
  private id: number | undefined;
  private tamanho: Tamanho = { colunas: 0, linhas: 0 };
  private naoConfirmados = 0;
  private digitou = false;
  private readonly fila: FilaEscrita;

  constructor(
    private readonly backend: Backend,
    private readonly emulador: Emulador,
    private readonly eventos: EventosSessao,
  ) {
    this.fila = new FilaEscrita((erro) => this.avisarFalha(erro));
  }

  get ativa(): boolean {
    return this.estado === 'abrindo' || this.estado === 'ativa';
  }

  async abrir(perfil: ResumoPerfil, tamanho: Tamanho): Promise<void> {
    this.estado = 'abrindo';
    this.tamanho = tamanho;
    const inicio = performance.now();
    const receber = (mensagem: MensagemSessao) => {
      if ('codigo' in mensagem) {
        const duracaoMs = performance.now() - inicio;
        const { digitou } = this;
        this.terminar({ codigo: mensagem.codigo, tipo: perfil.tipo, duracaoMs, digitou });
      } else {
        this.desenhar(mensagem);
      }
    };
    try {
      this.comecar(await this.backend.abrirSessao(perfil.id, tamanho, receber), tamanho);
    } catch (erro) {
      this.avisarFalha(erro);
      this.estado = 'terminada';
    }
  }

  digitar(texto: string): void {
    if (!this.ativa) return;
    this.digitou ||= !texto.startsWith(ESCAPE);
    this.fila.enfileirar(texto);
  }

  redimensionar(tamanho: Tamanho): void {
    this.tamanho = tamanho;
    if (this.id === undefined || !this.ativa) return;
    this.executar(this.backend.redimensionar(this.id, tamanho));
  }

  encerrar(): void {
    this.estado = 'terminada';
    this.fila.parar();
    if (this.id !== undefined) this.executar(this.backend.encerrar(this.id));
  }

  private comecar(id: number, tamanhoPedido: Tamanho): void {
    this.id = id;
    // O painel pode ter sido fechado, ou o shell ter terminado, enquanto a resposta vinha.
    if (this.estado !== 'abrindo') {
      this.executar(this.backend.encerrar(id));
      return;
    }
    this.estado = 'ativa';
    this.fila.iniciar((texto) => this.backend.escrever(id, texto));
    this.confirmarLote();
    if (this.tamanho !== tamanhoPedido) this.redimensionar(this.tamanho);
  }

  private desenhar(bytes: Uint8Array): void {
    this.emulador.escrever(bytes, () => {
      this.naoConfirmados += bytes.byteLength;
      this.confirmarLote();
    });
  }

  private confirmarLote(): void {
    if (this.id === undefined || this.naoConfirmados < LOTE_CONFIRMACAO) return;
    const bytes = this.naoConfirmados;
    this.naoConfirmados = 0;
    this.executar(this.backend.confirmarLeitura(this.id, bytes));
  }

  private terminar(fim: Encerramento): void {
    if (!this.ativa) return;
    this.estado = 'terminada';
    this.fila.parar();
    this.eventos.aoTerminar(fim);
  }

  private executar(chamada: Promise<void>): void {
    chamada.catch((erro: unknown) => this.avisarFalha(erro));
  }

  /** Falha de uma sessão que já acabou não interessa ao usuário. */
  private avisarFalha(erro: unknown): void {
    if (this.ativa) this.eventos.aoFalhar(erro);
  }
}
