/** Edição das cores de um tema criado pelo usuário. */

import type { Tema } from '@/domain/contrato/Tema';
import { MAXIMO_NOME_TEMA, NOMES_DAS_CORES } from '@/domain/temas';
import { botao, criar } from '../dom';
import type { ContextoPreferencias } from './contexto';

const TEMA_AO_EXCLUIR = 'kali-dark';
const CORES_PRINCIPAIS = [
  ['fundo', 'Fundo'],
  ['texto', 'Texto'],
  ['cursor', 'Cursor'],
  ['selecao', 'Seleção'],
] as const;

type Alterar = (mudar: (rascunho: Tema) => void) => void;

export function editorDeTema(tema: Tema, { gestor, redesenhar }: ContextoPreferencias) {
  const alterar: Alterar = (mudar) => {
    gestor.alterar((rascunho) => {
      const alvo = rascunho.temas.find((candidato) => candidato.id === tema.id);
      if (alvo) mudar(alvo);
    });
  };
  const excluir = () => {
    gestor.alterar((rascunho) => {
      rascunho.temas = rascunho.temas.filter((candidato) => candidato.id !== tema.id);
      rascunho.aparencia.temaId = TEMA_AO_EXCLUIR;
    });
    redesenhar();
  };
  return criar(
    'div',
    { classe: 'editor-tema' },
    criar(
      'div',
      { classe: 'editor-tema-topo' },
      campoDeNome(tema, alterar, redesenhar),
      botao('Excluir tema', excluir, 'botao botao-perigo'),
    ),
    criar('div', { classe: 'amostras' }, ...coresPrincipais(tema, alterar)),
    criar('div', { classe: 'amostras' }, ...coresDoTerminal(tema, alterar)),
  );
}

function campoDeNome(tema: Tema, alterar: Alterar, redesenhar: () => void): HTMLElement {
  const campo = criar('input', {
    classe: 'campo-texto',
    atributos: {
      type: 'text',
      value: tema.nome,
      maxlength: MAXIMO_NOME_TEMA,
      'aria-label': 'Nome do tema',
      autocomplete: 'off',
      spellcheck: 'false',
    },
    ao: {
      change: () => {
        // Sem nome o tema seria recusado: volta ao anterior.
        campo.value = campo.value.trim() || tema.nome;
        alterar((rascunho) => {
          rascunho.nome = campo.value;
        });
        redesenhar();
      },
    },
  });
  return campo;
}

function coresPrincipais(tema: Tema, alterar: Alterar): HTMLElement[] {
  return CORES_PRINCIPAIS.map(([chave, rotulo]) =>
    amostra(rotulo, tema[chave], (cor) => {
      alterar((rascunho) => {
        rascunho[chave] = cor;
      });
    }),
  );
}

function coresDoTerminal(tema: Tema, alterar: Alterar): HTMLElement[] {
  return NOMES_DAS_CORES.map((rotulo, posicao) =>
    amostra(rotulo, tema.cores[posicao] ?? tema.texto, (cor) => {
      alterar((rascunho) => {
        rascunho.cores[posicao] = cor;
      });
    }),
  );
}

function amostra(rotulo: string, cor: string, aoMudar: (cor: string) => void): HTMLElement {
  const campo = criar('input', {
    atributos: { type: 'color', value: cor, 'aria-label': rotulo, title: rotulo },
    ao: {
      input: () => aoMudar(campo.value),
    },
  });
  return criar('div', { classe: 'amostra' }, campo, criar('span', { texto: rotulo }));
}
