import { fireEvent, screen, waitFor, within } from '@testing-library/dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { abrirAplicacao, type Cenario } from '../apoio/cenario';

let c: Cenario;
beforeEach(async () => {
  c = await abrirAplicacao();
});

const abas = () => screen.getAllByRole('tab');

describe('divisória dos painéis', () => {
  const divisoria = () => screen.getByRole('separator', { name: 'Ajustar tamanho dos painéis' });
  const tamanho = () => divisoria().getAttribute('aria-valuenow');

  /** O jsdom não calcula o desenho: a área dos painéis vai de 100 a 300 nos dois eixos. */
  function medirArea(): void {
    divisoria().parentElement!.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
  }

  it('segue o mouse só enquanto está presa, sem deixar um painel sumir', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    medirArea();
    fireEvent.pointerMove(divisoria(), { clientX: 150 });
    expect(tamanho()).toBe('50');

    fireEvent.pointerDown(divisoria(), { button: 0, clientX: 200 });
    fireEvent.pointerMove(divisoria(), { clientX: 150 });
    expect(tamanho()).toBe('25');
    fireEvent.pointerMove(divisoria(), { clientX: 999 });
    expect(tamanho()).toBe('90');
    fireEvent.lostPointerCapture(divisoria());
    fireEvent.pointerMove(divisoria(), { clientX: 150 });
    expect(tamanho()).toBe('90');
  });

  it('em painéis um sobre o outro, acompanha a altura e ignora o botão direito', async () => {
    await c.teclar('{Control>}{Shift>}D{/Shift}{/Control}');
    medirArea();
    fireEvent.pointerDown(divisoria(), { button: 2 });
    fireEvent.pointerMove(divisoria(), { clientY: 260 });
    expect(tamanho()).toBe('50');
    fireEvent.pointerDown(divisoria(), { button: 0 });
    fireEvent.pointerMove(divisoria(), { clientY: 260 });
    expect(tamanho()).toBe('80');
  });

  it('pelas setas, e o tamanho continua depois de trocar de aba', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    divisoria().focus();
    await c.teclar('{ArrowRight}{ArrowRight}{ArrowUp}');
    const ajustado = tamanho();
    expect(Number(ajustado)).toBeGreaterThan(50);
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
    await c.usuario.pointer({ keys: '[MouseLeft]', target: abas()[0]! });
    expect(tamanho()).toBe(ajustado);

    await c.usuario.dblClick(divisoria());
    expect(tamanho()).toBe('50');
  });
});

describe('abas', () => {
  beforeEach(async () => {
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
  });

  it('o clique escolhe e o botão do meio fecha', async () => {
    await c.usuario.click(abas()[0]!);
    expect(c.abaAtiva()).toBe(0);
    fireEvent(abas()[1]!, new MouseEvent('auxclick', { button: 1, bubbles: true }));
    // Com uma aba só, a barra se esconde.
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(c.backend.sessao(1).encerrada).toBe(false);
    expect(c.backend.sessao(2).encerrada).toBe(true);
  });

  it('o X fecha a aba sem escolhê-la', async () => {
    await c.usuario.click(abas()[0]!.querySelector('.aba-fechar')!);
    expect(c.backend.sessao(1).encerrada).toBe(true);
    expect(c.backend.sessao(2).encerrada).toBe(false);
  });

  it('dois cliques renomeiam', async () => {
    await c.usuario.dblClick(abas()[0]!);
    const dialogo = await screen.findByRole('dialog');
    const campo = within(dialogo).getByRole('textbox');
    await c.usuario.clear(campo);
    await c.usuario.type(campo, 'servidor{Enter}');
    await waitFor(() => {
      expect(abas()[0]!.textContent).toBe('servidor');
    });
  });

  it('as setas passeiam e o Enter escolhe', async () => {
    abas()[1]!.focus();
    await c.teclar('{ArrowRight}');
    expect(document.activeElement).toBe(abas()[0]);
    expect(c.abaAtiva()).toBe(1);
    await c.teclar('{Enter}');
    expect(c.abaAtiva()).toBe(0);
  });
});

it('os botões da barra de título comandam a janela', async () => {
  for (const nome of ['Minimizar', 'Maximizar ou restaurar', 'Fechar janela'])
    await c.usuario.click(screen.getByRole('button', { name: nome }));
  expect(c.janela.chamadas.slice(0, 3)).toEqual(['minimizar', 'alternarMaximizada', 'fechar']);
});

describe('menu pelo teclado', () => {
  const emFoco = () => document.activeElement?.querySelector('.menu-rotulo')?.textContent;
  const rotulos = () =>
    [...screen.getAllByRole('menu').at(-1)!.querySelectorAll('.menu-item:not(:disabled)')].map(
      (item) => item.querySelector('.menu-rotulo')!.textContent,
    );

  it('vai ao começo e ao fim, dá a volta e passa ao menu ao lado', async () => {
    screen.getByRole('menuitem', { name: 'Arquivo' }).focus();
    await c.teclar('{Enter}');
    const itens = rotulos();
    expect(emFoco()).toBe(itens[0]);
    await c.teclar('{End}');
    expect(emFoco()).toBe(itens.at(-1));
    await c.teclar('{ArrowDown}');
    expect(emFoco()).toBe(itens[0]);
    await c.teclar('{ArrowUp}{Home}');
    expect(emFoco()).toBe(itens[0]);

    await c.teclar('{ArrowLeft}');
    expect(rotulos()).not.toEqual(itens);
    await c.teclar('{ArrowRight}');
    expect(rotulos()).toEqual(itens);
    await c.teclar('{Tab}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('abre o submenu de perfis para a direita e volta para a esquerda', async () => {
    await c.abrirMenu('Arquivo');
    const pai = screen
      .getAllByRole('menuitem')
      .find((item) => item.matches('.menu-item[aria-haspopup]'))!;
    pai.focus();
    await c.teclar('{ArrowRight}');
    expect(screen.getAllByRole('menu')).toHaveLength(2);
    expect(rotulos()).toContain(c.backend.perfis[0]!.nome);
    await c.teclar('{ArrowLeft}');
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(document.activeElement).toBe(pai);
  });

  it('um clique fora fecha sem escolher nada', async () => {
    await c.abrirMenu('Editar');
    fireEvent.pointerDown(document.querySelector('.painel')!);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(c.backend.sessoes).toHaveLength(1);
  });
});

describe('arquivo solto na janela', () => {
  const ponto = { x: 10, y: 10 };
  const soltarSobre = (alvo: Element | null, ...caminhos: string[]) => {
    document.elementFromPoint = () => alvo;
    c.janela.soltarArquivos({ caminhos, ponto });
    return new Promise((resolver) => setTimeout(resolver));
  };

  it('cola o caminho no painel que está embaixo dele, sem executar', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    const primeiro = document.querySelectorAll('.painel')[0]!.querySelector('.painel-terminal');
    await soltarSobre(primeiro, 'C:\\meus dados\\a.txt');
    expect(c.emulador(0).colado).toEqual(["'C:\\meus dados\\a.txt'"]);
    expect(c.emulador(1).colado).toEqual([]);
    expect(c.janela.chamadas).toContain('focar');
  });

  it('fora dos painéis, vale o que está em uso', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    await soltarSobre(null, 'C:\\a.txt');
    expect(c.emulador(1).colado).toEqual(['C:\\a.txt']);
  });

  it('com uma janela de diálogo aberta, nada acontece', async () => {
    await c.teclar('{Control>},{/Control}');
    await soltarSobre(null, 'C:\\a.txt');
    expect(c.emulador().colado).toEqual([]);
  });
});
