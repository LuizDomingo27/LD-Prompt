/** Conteúdo dos menus, na mesma organização do terminal do Kali. */

import { ACOES, teclasDaAcao, type Acao, type AtalhosPersonalizados } from '@/domain/atalhos';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { MenuDaBarra } from './barra-menu';
import type { EntradaMenu, ItemMenu } from './menu';

export interface FonteDosMenus {
  readonly atalhos: () => AtalhosPersonalizados;
  readonly perfis: () => readonly ResumoPerfil[];
  readonly executar: (acao: Acao) => void;
  readonly abrirPerfil: (perfil: ResumoPerfil) => void;
  readonly abrirServidores: () => void;
  /** Ausente quando não faz sentido: no Linux e em quem já é administrador. */
  readonly abrirAdministrador: (() => void) | undefined;
  readonly mostrarSobre: () => void;
}

const ACOES_DO_BOTAO_DIREITO: readonly (Acao | 'separador')[] = [
  'copiar',
  'colar',
  'selecionarTudo',
  'separador',
  'dividirLadoALado',
  'dividirEmpilhado',
  'fecharPainel',
  'separador',
  'aumentarFonte',
  'diminuirFonte',
  'restaurarFonte',
  'separador',
  'buscar',
  'limpar',
  'preferencias',
];

export function itensDePerfis(fonte: FonteDosMenus): EntradaMenu[] {
  const item = (perfil: ResumoPerfil): ItemMenu => ({
    rotulo: perfil.nome,
    aoAcionar: () => fonte.abrirPerfil(perfil),
  });
  const perfis = fonte.perfis();
  const locais = perfis.filter((perfil) => perfil.tipo !== 'ssh').map(item);
  const servidores = perfis.filter((perfil) => perfil.tipo === 'ssh').map(item);
  const gerenciar = { rotulo: 'Servidores SSH…', aoAcionar: fonte.abrirServidores };
  return [
    ...locais,
    'separador',
    ...servidores,
    ...(servidores.length > 0 ? (['separador'] as const) : []),
    gerenciar,
  ];
}

export function itensDoBotaoDireito(fonte: FonteDosMenus): EntradaMenu[] {
  return itensDeAcoes(fonte, ACOES_DO_BOTAO_DIREITO);
}

export function menusDaBarra(fonte: FonteDosMenus): MenuDaBarra[] {
  const acoes = (...lista: (Acao | 'separador')[]) => itensDeAcoes(fonte, lista);
  return [
    {
      rotulo: 'Arquivo',
      itens: () => [
        ...acoes('novaJanela'),
        ...itemDeAdministrador(fonte),
        ...acoes('novaAba'),
        { rotulo: 'Nova aba com', itens: itensDePerfis(fonte) },
        ...acoes('separador', 'fecharAba', 'sair'),
      ],
    },
    {
      rotulo: 'Ações',
      itens: () =>
        acoes(
          ...(['dividirLadoALado', 'dividirEmpilhado', 'fecharPainel', 'separador'] as const),
          ...(['painelEsquerda', 'painelDireita', 'painelCima', 'painelBaixo'] as const),
          ...(['separador', 'abaAnterior', 'proximaAba', 'renomearAba'] as const),
          ...(['separador', 'limpar'] as const),
        ),
    },
    {
      rotulo: 'Editar',
      itens: () =>
        acoes('copiar', 'colar', 'selecionarTudo', 'separador', 'buscar', 'preferencias'),
    },
    {
      rotulo: 'Exibir',
      itens: () =>
        acoes('aumentarFonte', 'diminuirFonte', 'restaurarFonte', 'separador', 'telaCheia'),
    },
    {
      rotulo: 'Ajuda',
      itens: () => [{ rotulo: 'Sobre o LD-Prompt', aoAcionar: fonte.mostrarSobre }],
    },
  ];
}

function itemDeAdministrador({ abrirAdministrador }: FonteDosMenus): ItemMenu[] {
  if (!abrirAdministrador) return [];
  return [{ rotulo: 'Nova janela como administrador', aoAcionar: abrirAdministrador }];
}

function itensDeAcoes(
  { atalhos, executar }: FonteDosMenus,
  acoes: readonly (Acao | 'separador')[],
): EntradaMenu[] {
  return acoes.map((acao) =>
    acao === 'separador'
      ? acao
      : {
          rotulo: ACOES[acao].rotulo,
          teclas: teclasDaAcao(acao, atalhos()),
          aoAcionar: () => executar(acao),
        },
  );
}
