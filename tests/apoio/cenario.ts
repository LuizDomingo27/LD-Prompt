import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';
import { Aplicacao } from '@/presentation/aplicacao';
import { BackendFalso, EmuladorFalso, JanelaFalsa, SistemaFalso } from './falsos';

let anterior: Aplicacao | undefined;

/** Abre o aplicativo inteiro com shells, janela e sistema falsos. */
export async function abrirAplicacao(preparar: (backend: BackendFalso) => void = () => undefined) {
  anterior?.encerrar();
  EmuladorFalso.criados = [];
  const backend = new BackendFalso();
  preparar(backend);
  const janela = new JanelaFalsa();
  const sistema = new SistemaFalso();
  const usuario = userEvent.setup({ document });
  const aplicacao = new Aplicacao({
    backend,
    janela,
    sistema,
    informacoes: await backend.informacoes(),
    criarEmulador: (estilo, ouvintes) => new EmuladorFalso(estilo, ouvintes),
  });
  anterior = aplicacao;
  await aplicacao.iniciar(document.body);

  return {
    backend,
    janela,
    sistema,
    usuario,
    emulador: (posicao = 0) => {
      const emulador = EmuladorFalso.criados[posicao];
      if (!emulador) throw new Error(`não há emulador ${posicao}`);
      return emulador;
    },
    teclar: async (teclas: string) => {
      await usuario.keyboard(teclas);
      await new Promise((resolver) => setTimeout(resolver));
    },
    abaAtiva: () =>
      screen.getAllByRole('tab').findIndex((aba) => aba.getAttribute('aria-selected') === 'true'),
    abrirMenu: async (nome: string) => {
      const botao =
        screen.queryByRole('menuitem', { name: nome }) ??
        screen.getByRole('button', { name: nome });
      await usuario.click(botao);
      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeTruthy();
      });
    },
    escolher: async (nome: string | RegExp) => {
      await usuario.click(screen.getByRole('menuitem', { name: nome }));
    },
  };
}

export type Cenario = Awaited<ReturnType<typeof abrirAplicacao>>;
