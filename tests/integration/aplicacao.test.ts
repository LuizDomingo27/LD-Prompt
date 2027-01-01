import { screen, waitFor, within } from '@testing-library/dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirAplicacao, type Cenario } from '../apoio/cenario';

async function esperarTitulo(c: Cenario, titulo: string): Promise<void> {
  await waitFor(() => {
    expect(c.janela.titulo).toBe(titulo);
  });
}

describe('abas', () => {
  let c: Cenario;
  beforeEach(async () => {
    c = await abrirAplicacao();
  });

  it('abre o primeiro perfil e, como no Kali, esconde a barra com uma aba só', () => {
    expect(c.backend.sessoes.map((sessao) => sessao.perfil)).toEqual(['shell:powershell']);
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('junta as trocas seguidas de título, que o CMD faz a cada comando', async () => {
    const trocas = vi.spyOn(c.janela, 'definirTitulo');
    for (let vez = 1; vez <= 1000; vez++) c.emulador().ouvintes.aoMudarTitulo(`comando ${vez}`);
    await waitFor(() => {
      expect(c.janela.titulo).toBe('comando 1000');
    });
    expect(trocas.mock.calls.length).toBeLessThan(5);
  });

  it('mostra no título o que o shell informar, sem interpretar como página', async () => {
    c.emulador().ouvintes.aoMudarTitulo('ana@estacao: <b>~</b>\u0007');
    await waitFor(() => {
      expect(c.janela.titulo).toBe('ana@estacao: <b>~</b>');
    });
    expect(screen.getByRole('banner').textContent).toContain('ana@estacao: <b>~</b>');
  });

  it('cria, troca e fecha abas pelo teclado', async () => {
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(2);
    });
    expect(c.abaAtiva()).toBe(1);
    await c.teclar('{Alt>}1{/Alt}');
    expect(c.abaAtiva()).toBe(0);
    await c.teclar('{Control>}{PageDown}{/Control}');
    expect(c.abaAtiva()).toBe(1);
    await c.teclar('{Control>}{Shift>}W{/Shift}{/Control}');
    expect(c.backend.sessao(2).encerrada).toBe(true);
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('abre o perfil escolhido na lista', async () => {
    await c.abrirMenu('Escolher o que abrir');
    await c.escolher('kali-linux');
    await waitFor(() => {
      expect(c.backend.sessoes[1]?.perfil).toBe('wsl:kali-linux');
    });
  });

  it('fecha a aba em foco com Delete, para quem não usa o mouse', async () => {
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
    (await screen.findByRole('tab', { selected: true })).focus();
    await c.usuario.keyboard('{Delete}');
    expect(c.backend.sessao(2).encerrada).toBe(true);
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('renomeia a aba e mantém o nome mesmo se o shell mudar o título', async () => {
    await c.teclar('{Alt>}{Shift>}S{/Shift}{/Alt}');
    const campo = screen.getByRole('textbox', { name: 'Nome da aba' });
    await c.usuario.clear(campo);
    await c.usuario.type(campo, 'Produção{Enter}');
    c.emulador().ouvintes.aoMudarTitulo('outro');
    await waitFor(() => {
      expect(c.janela.titulo).toBe('Produção');
    });
  });

  it('fecha a aba quando o usuário sai do shell, e a janela com a última', async () => {
    c.backend.sessao(1).terminar(0);
    await waitFor(() => {
      expect(c.janela.chamadas).toContain('destruir');
    });
  });
});

describe('painéis', () => {
  let c: Cenario;
  beforeEach(async () => {
    c = await abrirAplicacao();
  });

  it('divide com o mesmo perfil, navega e fecha devolvendo o espaço', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    await waitFor(() => {
      expect(c.backend.sessoes).toHaveLength(2);
    });
    const divisoria = screen.getByRole('separator');
    expect(divisoria.getAttribute('aria-valuenow')).toBe('50');

    divisoria.focus();
    await c.usuario.keyboard('{ArrowRight}');
    expect(divisoria.getAttribute('aria-valuenow')).toBe('55');

    await c.teclar('{Alt>}{ArrowLeft}{/Alt}');
    await c.teclar('{Control>}{Shift>}E{/Shift}{/Control}');
    expect(c.backend.sessao(1).encerrada).toBe(true);
    expect(c.backend.sessao(2).encerrada).toBe(false);
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('mantém o foco em quem digita quando o shell do outro painel termina', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    await waitFor(() => {
      expect(c.backend.sessoes).toHaveLength(2);
    });
    c.backend.sessao(1).terminar(0);
    const restante = document.querySelector('.painel')!;
    expect(document.querySelectorAll('.painel')).toHaveLength(1);
    expect(restante.contains(document.activeElement)).toBe(true);
  });

  it('encerra a busca no painel onde ela começou', async () => {
    await c.teclar('{Control>}{Shift>}R{/Shift}{/Control}');
    await c.teclar('{Control>}{Shift>}F{/Shift}{/Control}');
    await c.usuario.type(screen.getByRole('searchbox'), 'erro');
    await c.teclar('{Alt>}{ArrowLeft}{/Alt}');
    expect(c.emulador(1).buscas.at(-1)).toBe('fim');
    expect(c.emulador(0).buscas).toEqual([]);
  });

  it('reabrir troca a sessão antiga, mesmo que o fim dela chegue depois', async () => {
    c.backend.falhaAoRedimensionar = { codigo: 'interno', campo: null, mensagem: 'Falhou.' };
    c.emulador().ouvintes.aoRedimensionar({ colunas: 90, linhas: 20 });
    await c.usuario.click(await screen.findByRole('button', { name: 'Reabrir' }));
    await waitFor(() => {
      expect(c.backend.sessoes).toHaveLength(2);
    });
    expect(c.backend.sessao(1).encerrada).toBe(true);
    c.backend.sessao(1).terminar(0);
    expect(c.backend.sessao(2).encerrada).toBe(false);
    expect(c.janela.chamadas).not.toContain('destruir');
  });

  it('mantém a mensagem quando o SSH cai e deixa reabrir', async () => {
    await c.abrirMenu('Escolher o que abrir');
    await c.escolher('Homologação');
    await waitFor(() => {
      expect(c.backend.sessoes).toHaveLength(2);
    });
    c.backend.sessao(2).terminar(255);
    await waitFor(() => {
      expect(screen.getByText('A conexão terminou (código 255).')).toBeTruthy();
    });
    await c.usuario.click(screen.getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => {
      expect(c.backend.sessoes[2]?.perfil).toBe('ssh:srv-1');
    });
  });

  it('explica quando o perfil não abre', async () => {
    c.backend.falhaAoAbrir = {
      codigo: 'perfilNaoEncontrado',
      campo: null,
      mensagem: 'O perfil sumiu.',
    };
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
    await waitFor(() => {
      expect(screen.getByText('O perfil sumiu.')).toBeTruthy();
    });

    c.backend.falhaAoAbrir = undefined;
    expect(screen.queryByRole('button', { name: 'Reabrir' })).toBeNull();
    await c.usuario.click(screen.getByRole('button', { name: 'Abrir o perfil padrão' }));
    await waitFor(() => {
      expect(c.backend.sessoes[1]?.perfil).toBe('shell:powershell');
    });
    expect(screen.queryByText('O perfil sumiu.')).toBeNull();
  });
});

describe('copiar e colar', () => {
  let c: Cenario;
  beforeEach(async () => {
    c = await abrirAplicacao();
  });

  it('copia a seleção', async () => {
    c.emulador().selecionado = 'texto';
    await c.teclar('{Control>}{Shift>}C{/Shift}{/Control}');
    expect(c.sistema.areaDeTransferencia).toBe('texto');
  });

  it('cola uma linha direto, sem caracteres de controle', async () => {
    c.sistema.areaDeTransferencia = 'ls\u001b -la';
    await c.teclar('{Control>}{Shift>}V{/Shift}{/Control}');
    expect(c.emulador().colado).toEqual(['ls -la']);
  });

  it('pede confirmação quando a colagem executaria comandos', async () => {
    c.sistema.areaDeTransferencia = 'rm a\nrm b\n';
    await c.teclar('{Control>}{Shift>}V{/Shift}{/Control}');
    const dialogo = await screen.findByRole('dialog', { name: 'Colar 2 linhas?' });
    expect(within(dialogo).getByText(/rm a/)).toBeTruthy();
    expect(c.emulador().colado).toEqual([]);
    await c.usuario.click(within(dialogo).getByRole('button', { name: 'Colar' }));
    await waitFor(() => {
      expect(c.emulador().colado).toEqual(['rm a\nrm b\n']);
    });
  });

  it('não pergunta quando o shell protege a colagem', async () => {
    c.emulador().protegida = true;
    c.sistema.areaDeTransferencia = 'a\nb';
    await c.teclar('{Control>}{Shift>}V{/Shift}{/Control}');
    expect(c.emulador().colado).toEqual(['a\nb']);
  });
});

describe('colar sem passar pelo atalho', () => {
  /** Shift+Insert e o botão do meio do mouse chegam como o `paste` do navegador. */
  function colarPeloNavegador(texto: string) {
    const evento = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(evento, { clipboardData: { getData: () => texto } });
    document.querySelector('[data-montado]')!.dispatchEvent(evento);
    return evento;
  }

  it('limpa o texto e não deixa o emulador colar por conta própria', async () => {
    const c = await abrirAplicacao();
    const evento = colarPeloNavegador('ls\u001b -la');
    await waitFor(() => {
      expect(c.emulador().colado).toEqual(['ls -la']);
    });
    expect(evento.defaultPrevented).toBe(true);
  });

  it('pede a mesma confirmação para várias linhas', async () => {
    const c = await abrirAplicacao();
    colarPeloNavegador('del a\r\ndel b\r\n');
    expect(await screen.findByRole('dialog', { name: 'Colar 2 linhas?' })).toBeTruthy();
    expect(c.emulador().colado).toEqual([]);
  });
});

describe('copiar ao selecionar', () => {
  it('só copia com a opção ligada', async () => {
    const c = await abrirAplicacao();
    c.emulador().ouvintes.aoSelecionar('antes');
    expect(c.sistema.areaDeTransferencia).toBe('');

    const ligada = await abrirAplicacao((backend) => {
      backend.configuracoes.comportamento.copiarAoSelecionar = true;
    });
    ligada.emulador().ouvintes.aoSelecionar('depois');
    expect(ligada.sistema.areaDeTransferencia).toBe('depois');
  });
});

describe('menus e busca', () => {
  let c: Cenario;
  beforeEach(async () => {
    c = await abrirAplicacao();
  });

  it('tem os menus do Kali e mostra os atalhos', async () => {
    const barra = screen.getByRole('menubar');
    const nomes = within(barra)
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(nomes).toEqual(['Arquivo', 'Ações', 'Editar', 'Exibir', 'Ajuda']);
    await c.abrirMenu('Ações');
    expect(screen.getByRole('menuitem', { name: /Dividir lado a lado/ }).textContent).toContain(
      'Ctrl+Shift+R',
    );
  });

  it('oferece o zoom no botão direito, como no Kali', async () => {
    document
      .querySelector('.painel')!
      .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await c.escolher(/Aumentar fonte/);
    expect(c.emulador().estilo.aparencia.tamanhoFonte).toBe(15);
  });

  it('funciona só com o teclado e devolve o foco ao terminal', async () => {
    await c.abrirMenu('Editar');
    await c.usuario.keyboard('{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: /Tela cheia/ })).toBeTruthy();
    const antes = c.emulador().focado;
    await c.usuario.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(c.emulador().focado).toBeGreaterThan(antes);
  });

  it('fecha o menu aberto ao criar uma aba pelo botão', async () => {
    await c.abrirMenu('Editar');
    await c.usuario.click(screen.getByRole('button', { name: 'Nova aba' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
  });

  it('busca no terminal e avisa quando não encontra', async () => {
    await c.teclar('{Control>}{Shift>}F{/Shift}{/Control}');
    const campo = screen.getByRole('searchbox', { name: 'Buscar no terminal' });
    await c.usuario.type(campo, 'erro{Enter}');
    expect(c.emulador().buscas.at(-1)).toBe('proximo:erro');
    c.emulador().encontra = false;
    await c.usuario.type(campo, 'x');
    expect(screen.getByText('Nada encontrado')).toBeTruthy();
    await c.usuario.keyboard('{Escape}');
    expect(c.emulador().buscas.at(-1)).toBe('fim');
  });

  it('não mostra o menu do navegador, que recarregaria a página e perderia as sessões', async () => {
    const naoBloqueado = (alvo: Element) =>
      alvo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    expect(naoBloqueado(screen.getByRole('banner'))).toBe(false);
    expect(naoBloqueado(document.body)).toBe(false);

    await c.teclar('{Control>}{Shift>}F{/Shift}{/Control}');
    expect(naoBloqueado(screen.getByRole('searchbox'))).toBe(true);
  });

  it('abre link só por ação do usuário no terminal', () => {
    c.emulador().ouvintes.aoAbrirLink('https://exemplo.test/');
    expect(c.sistema.links).toEqual(['https://exemplo.test/']);
  });
});

describe('fechar a janela', () => {
  it('pergunta quando há mais de uma sessão aberta', async () => {
    const c = await abrirAplicacao();
    await c.teclar('{Control>}{Shift>}T{/Shift}{/Control}');
    await waitFor(() => {
      expect(c.backend.sessoes).toHaveLength(2);
    });
    c.janela.pedirFechamento();
    const dialogo = await screen.findByRole('dialog', { name: 'Fechar 2 sessões?' });
    await c.usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(c.janela.chamadas).not.toContain('destruir');

    c.janela.pedirFechamento();
    const outro = await screen.findByRole('dialog', { name: 'Fechar 2 sessões?' });
    await c.usuario.click(within(outro).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => {
      expect(c.janela.chamadas).toContain('destruir');
    });
  });

  it('fecha direto com uma sessão só', async () => {
    const c = await abrirAplicacao();
    c.janela.pedirFechamento();
    await waitFor(() => {
      expect(c.janela.chamadas).toContain('destruir');
    });
  });
});

describe('abertura', () => {
  it('usa o perfil padrão e avisa quando o arquivo de configuração era inválido', async () => {
    const c = await abrirAplicacao((backend) => {
      backend.configuracoes.comportamento.perfilPadrao = 'wsl:kali-linux';
      backend.aviso = 'O arquivo estava inválido.';
    });
    expect(c.backend.sessoes[0]?.perfil).toBe('wsl:kali-linux');
    expect(screen.getByText('O arquivo estava inválido.')).toBeTruthy();
  });

  it('avisa e abre o primeiro perfil quando o padrão não existe mais', async () => {
    const c = await abrirAplicacao((backend) => {
      backend.configuracoes.comportamento.perfilPadrao = 'wsl:apagada';
    });
    expect(c.backend.sessoes[0]?.perfil).toBe('shell:powershell');
    expect(screen.getByText(/perfil padrão não está mais disponível/)).toBeTruthy();
  });

  it('explica quando não há shell nenhum', async () => {
    await abrirAplicacao((backend) => {
      backend.perfis = [];
    });
    expect(screen.getByText('Nenhum shell foi encontrado nesta máquina.')).toBeTruthy();
  });
});

describe('janela de administrador', () => {
  const noWindows = (administrador: boolean) =>
    abrirAplicacao((backend) => {
      backend.sistema = { ...backend.sistema, compilacaoWindows: 26_100, administrador };
    });
  const ITEM = 'Nova janela como administrador';

  it('se identifica no título, sem o shell poder esconder isso', async () => {
    const c = await noWindows(true);
    await esperarTitulo(c, 'Administrador: PowerShell');
    c.emulador().ouvintes.aoMudarTitulo('ana@estacao');
    await esperarTitulo(c, 'Administrador: ana@estacao');
  });

  it('não repete a marca que o Windows já pôs no título do shell', async () => {
    const c = await noWindows(true);
    for (const marca of ['Administrador', 'Administrator']) {
      c.emulador().ouvintes.aoMudarTitulo(`${marca}: Windows PowerShell`);
      await esperarTitulo(c, 'Administrador: Windows PowerShell');
      c.emulador().ouvintes.aoMudarTitulo('outro');
      await esperarTitulo(c, 'Administrador: outro');
    }
  });

  it('é oferecida no menu de uma janela comum do Windows', async () => {
    const c = await noWindows(false);
    await c.abrirMenu('Arquivo');
    await c.escolher(ITEM);
    expect(c.backend.janelasDeAdministrador).toBe(1);
    await esperarTitulo(c, 'PowerShell');
  });

  it('não é oferecida a quem já é administrador, nem no Linux', async () => {
    for (const abrir of [() => noWindows(true), () => abrirAplicacao()]) {
      const c = await abrir();
      await c.abrirMenu('Arquivo');
      expect(screen.queryByRole('menuitem', { name: ITEM })).toBeNull();
      document.body.replaceChildren();
    }
  });
});

it('avisa quando a pasta pedida ao abrir não existe', async () => {
  await abrirAplicacao((backend) => {
    backend.sistema = { ...backend.sistema, aviso: '"C:\\nao" não é uma pasta.' };
  });
  expect(screen.getByRole('status').textContent).toContain('não é uma pasta');
});
