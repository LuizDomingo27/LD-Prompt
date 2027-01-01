/** Configuração em uso: aplica na hora, salva depois e avisa quem depende dela. */

import type { Configuracoes } from '@/domain/contrato/Configuracoes';
import type { Backend, Cancelar } from './portas';

/** Junta as mudanças de um controle deslizante em uma gravação só. */
export const ESPERA_PARA_SALVAR_MS = 300;

/** `fora` é o que não partiu desta tela: outra janela, ou a volta ao valor salvo após uma recusa. */
export type OrigemDaMudanca = 'tela' | 'fora';
type Ouvinte = (configuracoes: Configuracoes, origem: OrigemDaMudanca) => void;

export class GestorConfiguracoes {
  private salva: Configuracoes;
  private espera: ReturnType<typeof setTimeout> | undefined;
  private gravacao: Promise<void> = Promise.resolve();
  private readonly ouvintes = new Set<Ouvinte>();

  constructor(
    private readonly backend: Pick<Backend, 'salvarConfiguracoes'>,
    private emUso: Configuracoes,
    private readonly aoFalhar: (erro: unknown) => void,
  ) {
    this.salva = emUso;
  }

  get atual(): Configuracoes {
    return this.emUso;
  }

  assinar(ouvinte: Ouvinte): Cancelar {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  }

  alterar(mudar: (rascunho: Configuracoes) => void): void {
    const rascunho = structuredClone(this.emUso);
    mudar(rascunho);
    this.usar(rascunho, 'tela');
    clearTimeout(this.espera);
    this.espera = setTimeout(() => void this.concluir(), ESPERA_PARA_SALVAR_MS);
  }

  /** Salva primeiro e só aplica se for aceito. A recusa volta para quem chamou. */
  async tentar(mudar: (rascunho: Configuracoes) => void): Promise<void> {
    await this.concluir();
    const rascunho = structuredClone(this.emUso);
    mudar(rascunho);
    await this.backend.salvarConfiguracoes(rascunho);
    this.salva = rascunho;
    this.usar(rascunho, 'tela');
  }

  /** Configuração vinda de outra janela, que já a salvou. */
  receber(configuracoes: Configuracoes): void {
    clearTimeout(this.espera);
    this.espera = undefined;
    this.salva = configuracoes;
    this.usar(configuracoes, 'fora');
  }

  /** Salva agora o que estiver pendente e espera terminar. */
  concluir(): Promise<void> {
    if (this.espera !== undefined) {
      clearTimeout(this.espera);
      this.espera = undefined;
      this.gravacao = this.gravacao.then(() => this.gravar(this.emUso));
    }
    return this.gravacao;
  }

  private async gravar(configuracoes: Configuracoes): Promise<void> {
    try {
      await this.backend.salvarConfiguracoes(configuracoes);
      this.salva = configuracoes;
    } catch (erro) {
      this.usar(this.salva, 'fora');
      this.aoFalhar(erro);
    }
  }

  private usar(configuracoes: Configuracoes, origem: OrigemDaMudanca): void {
    this.emUso = configuracoes;
    for (const ouvinte of this.ouvintes) ouvinte(configuracoes, origem);
  }
}
