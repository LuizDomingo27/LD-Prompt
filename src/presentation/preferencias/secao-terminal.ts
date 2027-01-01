/** O que abrir, histórico e proteções. */

import type { Comportamento } from '@/domain/contrato/Comportamento';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import { criar } from '../dom';
import { grupo, interruptor, linha, seletor } from './campos';
import type { ContextoPreferencias } from './contexto';

const PRIMEIRO_DA_LISTA = '';
const HISTORICOS = [1_000, 10_000, 50_000, 100_000];

type Mudar = <Campo extends keyof Comportamento>(
  campo: Campo,
) => (valor: Comportamento[Campo]) => void;

export function secaoTerminal({ gestor, perfis }: ContextoPreferencias): HTMLElement {
  const { comportamento } = gestor.atual;
  const mudar: Mudar = (campo) => (valor) => {
    gestor.alterar((rascunho) => {
      rascunho.comportamento[campo] = valor;
    });
  };
  const chave = (
    rotulo: string,
    campo: 'promptKali' | 'confirmarColagem' | 'copiarAoSelecionar' | 'confirmarFechamento',
    explicacao?: string,
  ) => linha(rotulo, interruptor(rotulo, comportamento[campo], mudar(campo)), explicacao);

  return criar(
    'div',
    {},
    grupo(
      'Ao abrir',
      linha('Perfil padrão', seletorDePerfil(comportamento, perfis(), mudar)),
      chave(
        'Prompt do Kali',
        'promptKali',
        'No Bash, no PowerShell e no CMD, a partir da próxima aba. O prompt do seu $PROFILE é mantido.',
      ),
    ),
    grupo(
      'Texto',
      linha(
        'Histórico',
        seletorDeHistorico(comportamento, mudar),
        'Quanto dá para rolar para trás em cada painel.',
      ),
      chave('Copiar ao selecionar', 'copiarAoSelecionar'),
    ),
    grupo(
      'Proteções',
      chave(
        'Confirmar colagem de várias linhas',
        'confirmarColagem',
        'Mostra o texto antes, quando o shell executaria tudo direto.',
      ),
      chave('Confirmar ao fechar várias sessões', 'confirmarFechamento'),
    ),
  );
}

function seletorDePerfil(
  { perfilPadrao }: Comportamento,
  perfis: readonly ResumoPerfil[],
  mudar: Mudar,
): HTMLElement {
  const opcoes = [
    { valor: PRIMEIRO_DA_LISTA, rotulo: 'O primeiro da lista' },
    ...perfis.map((perfil) => ({ valor: perfil.id, rotulo: perfil.nome })),
  ];
  return seletor('Perfil padrão', opcoes, perfilPadrao ?? PRIMEIRO_DA_LISTA, (valor) =>
    mudar('perfilPadrao')(valor === PRIMEIRO_DA_LISTA ? null : valor),
  );
}

function seletorDeHistorico({ linhasHistorico }: Comportamento, mudar: Mudar): HTMLElement {
  const opcoes = [...new Set([...HISTORICOS, linhasHistorico])]
    .sort((a, b) => a - b)
    .map((linhas) => ({
      valor: String(linhas),
      rotulo: `${linhas.toLocaleString('pt-BR')} linhas`,
    }));
  return seletor('Histórico', opcoes, String(linhasHistorico), (valor) =>
    mudar('linhasHistorico')(Number(valor)),
  );
}
