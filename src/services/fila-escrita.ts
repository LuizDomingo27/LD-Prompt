/** Envia a digitação ao shell na ordem certa, um envio por vez. */

/** Maior texto por envio. Fica bem abaixo do limite de 1 MiB do Rust. */
export const TAMANHO_MAXIMO_ENVIO = 64 * 1024;

export class FilaEscrita {
  private pendente = '';
  private enviando = false;
  private enviar: ((texto: string) => Promise<void>) | undefined;

  constructor(private readonly aoFalhar: (erro: unknown) => void) {}

  /** Libera o envio. Antes disso, o que chega fica guardado. */
  iniciar(enviar: (texto: string) => Promise<void>): void {
    this.enviar = enviar;
    void this.escoar();
  }

  enfileirar(texto: string): void {
    this.pendente += texto;
    void this.escoar();
  }

  parar(): void {
    this.enviar = undefined;
    this.pendente = '';
  }

  private async escoar(): Promise<void> {
    if (this.enviando) return;
    this.enviando = true;
    try {
      while (this.enviar && this.pendente !== '') await this.enviar(this.retirarParte());
    } catch (erro) {
      this.parar();
      this.aoFalhar(erro);
    } finally {
      this.enviando = false;
    }
  }

  private retirarParte(): string {
    let fim = Math.min(this.pendente.length, TAMANHO_MAXIMO_ENVIO);
    // Não separa as duas metades de um emoji entre dois envios.
    if (fim < this.pendente.length && !this.pendente.slice(0, fim).isWellFormed()) fim -= 1;
    const parte = this.pendente.slice(0, fim);
    this.pendente = this.pendente.slice(fim);
    return parte;
  }
}
