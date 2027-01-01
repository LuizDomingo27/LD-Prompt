import { screen, waitFor, within } from '@testing-library/dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { abrirAplicacao, type Cenario } from '../apoio/cenario';

let c: Cenario;
beforeEach(async () => {
  c = await abrirAplicacao();
  await c.teclar('{Control>},{/Control}');
});

const dialogo = () => screen.getByRole('dialog', { name: 'Preferências' });
const secao = (nome: string) => c.usuario.click(screen.getByRole('tab', { name: nome }));
const ultimaSalva = () => c.backend.salvas.at(-1);

function mover(controle: HTMLElement, valor: string) {
  (controle as HTMLInputElement).value = valor;
  controle.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('aparência', () => {
  it('troca o tema na hora, no terminal e na janela, e salva', async () => {
    await c.usuario.click(screen.getByRole('radio', { name: 'Dracula' }));
    expect(c.emulador().estilo.paleta.cores['foreground']).toBe('#f8f8f2');
    expect(document.documentElement.style.getPropertyValue('--texto')).toBe('#f8f8f2');
    await waitFor(() => {
      expect(ultimaSalva()?.aparencia.temaId).toBe('dracula');
    });
  });

  it('muda fonte, tamanho, transparência e cursor', async () => {
    await c.usuario.selectOptions(screen.getByRole('combobox', { name: 'Fonte' }), 'Consolas');
    mover(screen.getByRole('slider', { name: 'Opacidade da janela' }), '70');
    await c.usuario.click(screen.getByRole('button', { name: 'Aumentar tamanho da fonte' }));
    await c.usuario.click(screen.getByRole('radio', { name: 'Barra' }));
    expect(c.emulador().estilo.aparencia).toMatchObject({
      fonte: 'Consolas',
      opacidade: 70,
      tamanhoFonte: 15,
      cursor: 'barra',
    });
    expect(document.documentElement.style.getPropertyValue('--fundo-janela')).toContain('70%');
  });

  it('cria, edita e exclui um tema próprio', async () => {
    await c.usuario.click(screen.getByRole('button', { name: 'Criar tema a partir deste' }));
    mover(screen.getByLabelText('Fundo'), '#102030');
    expect(c.emulador().estilo.paleta.cores['background']).toBe('#10203000');
    expect(screen.getByRole('radio', { name: 'Kali Dark (cópia)' })).toBeTruthy();

    await c.usuario.click(screen.getByRole('button', { name: 'Excluir tema' }));
    expect(screen.queryByRole('radio', { name: 'Kali Dark (cópia)' })).toBeNull();
    await waitFor(() => {
      expect(ultimaSalva()).toMatchObject({ temas: [], aparencia: { temaId: 'kali-dark' } });
    });
  });

  it('renomeia o tema próprio, mas não o deixa sem nome, e troca uma cor do terminal', async () => {
    await c.usuario.click(screen.getByRole('button', { name: 'Criar tema a partir deste' }));
    const nome = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do tema' });
    await c.usuario.clear(nome());
    await c.usuario.type(nome(), 'Da equipe');
    await c.usuario.tab();
    expect(screen.getByRole('radio', { name: 'Da equipe' })).toBeTruthy();
    await c.usuario.clear(nome());
    await c.usuario.tab();
    expect(nome().value).toBe('Da equipe');

    mover(screen.getByLabelText('Vermelho'), '#ab0000');
    expect(c.emulador().estilo.paleta.cores['red']).toBe('#ab0000');
  });

  it('volta o controle ao valor em uso quando o Rust recusa', async () => {
    c.backend.falhaAoSalvar = { codigo: 'interno', campo: null, mensagem: 'Disco cheio.' };
    const controle = (checked: boolean) =>
      screen.queryByRole('switch', { name: 'Cursor piscante', checked });
    const antes = controle(true) !== null;
    await c.usuario.click(screen.getByRole('switch', { name: 'Cursor piscante' }));
    expect(controle(!antes)).toBeTruthy();
    await screen.findByText('Disco cheio.');
    expect(controle(antes)).toBeTruthy();
  });

  it('mostra o que outra janela mudou', () => {
    const novas = structuredClone(c.backend.configuracoes);
    novas.aparencia.temaId = 'nord';
    c.backend.avisarOutraJanela(novas);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Nord' }).checked).toBe(true);
  });

  it('acompanha o tema claro ou escuro do sistema', async () => {
    c.sistema.escuro = false;
    await c.usuario.click(screen.getByRole('switch', { name: 'Acompanhar o sistema' }));
    expect(document.documentElement.dataset['tom']).toBe('claro');
    c.sistema.escuro = true;
    c.sistema.mudarTema();
    expect(document.documentElement.dataset['tom']).toBe('escuro');
  });

  it('o zoom pelo teclado respeita o limite e volta ao original', async () => {
    await c.usuario.click(screen.getByRole('button', { name: 'Fechar preferências' }));
    await c.teclar('{Control>}+{/Control}');
    expect(c.emulador().estilo.aparencia.tamanhoFonte).toBe(15);
    for (let i = 0; i < 10; i += 1) await c.teclar('{Control>}-{/Control}');
    expect(c.emulador().estilo.aparencia.tamanhoFonte).toBe(8);
    await c.teclar('{Control>}0{/Control}');
    expect(c.emulador().estilo.aparencia.tamanhoFonte).toBe(14);
  });
});

describe('terminal', () => {
  it('define perfil padrão, histórico e prompt', async () => {
    await secao('Terminal');
    const perfil = screen.getByRole('combobox', { name: 'Perfil padrão' });
    await c.usuario.selectOptions(perfil, 'kali-linux');
    await c.usuario.click(screen.getByRole('switch', { name: 'Prompt do Kali' }));
    await c.usuario.selectOptions(screen.getByRole('combobox', { name: 'Histórico' }), '50000');
    await waitFor(() => {
      expect(ultimaSalva()?.comportamento).toMatchObject({
        perfilPadrao: 'wsl:kali-linux',
        promptKali: false,
        linhasHistorico: 50_000,
      });
    });
  });
});

describe('atalhos', () => {
  it('grava a combinação nova, recusa a repetida e volta ao original', async () => {
    await secao('Atalhos');
    const linha = () => screen.getByRole('button', { name: /^Nova aba:/ });
    await c.usuario.click(linha());
    await c.usuario.keyboard('{Control>}{Shift>}C{/Shift}{/Control}');
    expect(screen.getByText('Já usado por "Copiar".')).toBeTruthy();
    await c.usuario.keyboard('{Control>}{Shift>}Y{/Shift}{/Control}');
    expect(linha().getAttribute('aria-label')).toBe('Nova aba: Ctrl+Shift+Y');

    await c.usuario.click(screen.getByRole('button', { name: 'Restaurar atalhos' }));
    expect(linha().getAttribute('aria-label')).toBe('Nova aba: Ctrl+Shift+T');
    await waitFor(() => {
      expect(ultimaSalva()?.atalhos).toEqual({});
    });
  });

  it('Backspace desliga o atalho e Esc desiste', async () => {
    await secao('Atalhos');
    const linha = () => screen.getByRole('button', { name: /^Copiar:/ });
    await c.usuario.click(linha());
    await c.usuario.keyboard('{Escape}');
    expect(linha().getAttribute('aria-label')).toBe('Copiar: Ctrl+Shift+C');
    expect(dialogo()).toBeTruthy();
    await c.usuario.click(linha());
    await c.usuario.keyboard('{Backspace}');
    expect(linha().getAttribute('aria-label')).toBe('Copiar: sem atalho');
  });
});

describe('servidores', () => {
  async function preencher(campos: Record<string, string>) {
    for (const [nome, valor] of Object.entries(campos)) {
      const campo = screen.getByRole('textbox', { name: nome });
      await c.usuario.clear(campo);
      await c.usuario.type(campo, valor);
    }
  }

  it('cadastra, edita e remove um servidor', async () => {
    await secao('Servidores SSH');
    await c.usuario.click(screen.getByRole('button', { name: 'Adicionar servidor' }));
    await preencher({ Nome: 'Banco', Usuário: 'ana', Host: '192.0.2.10', Porta: '2222' });
    await c.usuario.click(screen.getByRole('button', { name: 'Salvar servidor' }));
    await waitFor(() => {
      expect(ultimaSalva()?.servidores).toMatchObject([
        { nome: 'Banco', usuario: 'ana', host: '192.0.2.10', porta: 2222, chave: null },
      ]);
    });

    await c.usuario.click(screen.getByRole('button', { name: 'Editar Banco' }));
    await preencher({ Nome: 'Banco 2' });
    await c.usuario.click(screen.getByRole('button', { name: 'Salvar servidor' }));
    await waitFor(() => {
      expect(screen.getByText('Banco 2')).toBeTruthy();
    });

    await c.usuario.click(screen.getByRole('button', { name: 'Remover Banco 2' }));
    const pergunta = await screen.findByRole('dialog', { name: 'Remover "Banco 2"?' });
    await c.usuario.click(within(pergunta).getByRole('button', { name: 'Remover' }));
    await waitFor(() => {
      expect(ultimaSalva()?.servidores).toEqual([]);
    });
  });

  it('mostra no campo o motivo da recusa do Rust e não perde o que foi digitado', async () => {
    c.backend.falhaAoSalvar = {
      codigo: 'validacao',
      campo: 'servidores.0.host',
      mensagem: 'Use só letras.',
    };
    await secao('Servidores SSH');
    await c.usuario.click(screen.getByRole('button', { name: 'Adicionar servidor' }));
    await preencher({ Nome: 'X', Usuário: 'ana', Host: '-o' });
    await c.usuario.click(screen.getByRole('button', { name: 'Salvar servidor' }));
    const host = screen.getByRole('textbox', { name: 'Host' });
    await waitFor(() => {
      expect(host.getAttribute('aria-invalid')).toBe('true');
    });
    expect(screen.getByText('Use só letras.')).toBeTruthy();
    expect((host as HTMLInputElement).value).toBe('-o');
  });
});
