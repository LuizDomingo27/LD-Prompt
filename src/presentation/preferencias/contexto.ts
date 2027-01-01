/** O que cada seção das preferências recebe. */

import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { GestorConfiguracoes } from '@/services/gestor-configuracoes';

export interface ContextoPreferencias {
  readonly gestor: GestorConfiguracoes;
  readonly perfis: () => readonly ResumoPerfil[];
  readonly fontes: readonly string[];
  /** Desenha a seção de novo, quando a mudança cria ou remove itens. */
  readonly redesenhar: () => void;
  /** Os servidores mudaram: a lista de perfis precisa ser lida outra vez. */
  readonly aoMudarServidores: () => void;
}

export type Secao = (contexto: ContextoPreferencias) => HTMLElement;
