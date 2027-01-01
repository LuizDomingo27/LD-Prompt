import { PhysicalPosition } from '@tauri-apps/api/dpi';
import type { DragDropEvent } from '@tauri-apps/api/webview';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const readText = vi.hoisted(() => vi.fn<() => Promise<string>>());
const openUrl = vi.hoisted(() => vi.fn<(url: string) => Promise<void>>());
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ readText, writeText: vi.fn() }));
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl }));
const janelaDoTauri = vi.hoisted(() => ({
  isFullscreen: vi.fn<() => Promise<boolean>>(),
  setFullscreen: vi.fn<(ligada: boolean) => Promise<void>>(),
  onCloseRequested: vi.fn<(ouvinte: (evento: Event) => void) => Promise<void>>(),
}));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => janelaDoTauri }));
const onDragDropEvent = vi.hoisted(() =>
  vi.fn<(ouvinte: (evento: { payload: DragDropEvent }) => void) => Promise<void>>(),
);
vi.mock('@tauri-apps/api/webview', () => ({ getCurrentWebview: () => ({ onDragDropEvent }) }));

describe('SistemaTauri', () => {
  let sistema: import('@/infrastructure/sistema-tauri').SistemaTauri;
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }));
    const { SistemaTauri } = await import('@/infrastructure/sistema-tauri');
    sistema = new SistemaTauri();
  });

  it('trata área de transferência sem texto como vazia', async () => {
    readText.mockRejectedValue(
      'The clipboard contents were not available in the requested format or the clipboard is empty.',
    );
    expect(await sistema.lerAreaDeTransferencia()).toBe('');
  });

  it('não esconde outra falha da área de transferência', async () => {
    readText.mockRejectedValue('The native clipboard is not accessible');
    await expect(sistema.lerAreaDeTransferencia()).rejects.toThrow('not accessible');
  });

  it('só abre links da web', async () => {
    openUrl.mockResolvedValue();
    for (const url of ['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'nada'])
      await sistema.abrirLink(url);
    expect(openUrl).not.toHaveBeenCalled();
    await sistema.abrirLink('https://exemplo.test/');
    expect(openUrl).toHaveBeenCalledWith('https://exemplo.test/');
  });
});

describe('JanelaTauri', () => {
  it('entra e sai da tela cheia', async () => {
    const { JanelaTauri } = await import('@/infrastructure/sistema-tauri');
    for (const ligada of [false, true]) {
      janelaDoTauri.isFullscreen.mockResolvedValue(ligada);
      await new JanelaTauri().alternarTelaCheia();
      expect(janelaDoTauri.setFullscreen).toHaveBeenLastCalledWith(!ligada);
    }
  });

  it('segura o fechamento para a tela poder perguntar antes', async () => {
    const { JanelaTauri } = await import('@/infrastructure/sistema-tauri');
    const ouvinte = vi.fn();
    await new JanelaTauri().aoPedirFechamento(ouvinte);
    const evento = new Event('close', { cancelable: true });
    janelaDoTauri.onCloseRequested.mock.calls[0]![0](evento);
    expect(evento.defaultPrevented).toBe(true);
    expect(ouvinte).toHaveBeenCalledOnce();
  });

  describe('arquivo solto em uma tela com escala de 200%', () => {
    async function soltar(navegador: string, payload: DragDropEvent) {
      vi.stubGlobal('devicePixelRatio', 2);
      vi.stubGlobal('navigator', { userAgent: navegador });
      const { JanelaTauri } = await import('@/infrastructure/sistema-tauri');
      const ouvinte = vi.fn();
      await new JanelaTauri().aoSoltarArquivos(ouvinte);
      onDragDropEvent.mock.lastCall![0]({ payload });
      return ouvinte;
    }
    const position = new PhysicalPosition(300, 200);
    const solto: DragDropEvent = { type: 'drop', paths: ['/nota.txt'], position };

    it('no Windows, converte a posição da tela para a da página', async () => {
      const ouvinte = await soltar('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', solto);
      const ponto = expect.objectContaining({ x: 150, y: 100 }) as unknown;
      expect(ouvinte).toHaveBeenCalledExactlyOnceWith({ caminhos: ['/nota.txt'], ponto });
    });

    it('no Linux, usa a posição como veio, que já é a da página', async () => {
      const ouvinte = await soltar('Mozilla/5.0 (X11; Linux x86_64)', solto);
      const ponto = expect.objectContaining({ x: 300, y: 200 }) as unknown;
      expect(ouvinte).toHaveBeenCalledExactlyOnceWith({ caminhos: ['/nota.txt'], ponto });
    });

    it('ignora o que só passou por cima e o que não é arquivo', async () => {
      const passando: DragDropEvent = { type: 'over', position };
      expect(await soltar('Windows', passando)).not.toHaveBeenCalled();
      expect(await soltar('Windows', { ...solto, paths: [] })).not.toHaveBeenCalled();
    });
  });
});
