import { screen } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { iniciarAplicacao } from '@/presentation/partida';
import { BackendFalso, EmuladorFalso, JanelaFalsa, SistemaFalso } from '../apoio/falsos';

it('uma falha na partida explica o problema, vai para o log e deixa fechar a janela', async () => {
  const backend = new BackendFalso();
  backend.falhaAoCarregar = new Error('ponte fora do ar');
  const janela = new JanelaFalsa();
  await iniciarAplicacao(document.body, {
    backend,
    janela,
    sistema: new SistemaFalso(),
    fabrica: () => (estilo, ouvintes) => new EmuladorFalso(estilo, ouvintes),
  });

  expect(screen.getByRole('alert').textContent).toContain('O LD-Prompt não pôde iniciar.');
  expect(backend.falhas[0]).toContain('ponte fora do ar');
  await userEvent.setup({ document }).click(screen.getByRole('button', { name: 'Fechar' }));
  expect(janela.chamadas).toEqual(['destruir']);
});
