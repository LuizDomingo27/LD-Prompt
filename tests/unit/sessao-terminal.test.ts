import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LOTE_CONFIRMACAO, SessaoTerminal } from '@/services/sessao-terminal';
import type { EstiloEmulador, OuvintesEmulador } from '@/services/portas';
import { BackendFalso, EmuladorFalso, PERFIS, TAMANHO_PADRAO } from '../apoio/falsos';

const PERFIL = PERFIS[0]!;

describe('SessaoTerminal', () => {
  let backend: BackendFalso;
  let emulador: EmuladorFalso;
  const aoTerminar = vi.fn();
  const aoFalhar = vi.fn();

  function criar() {
    return new SessaoTerminal(backend, emulador, { aoTerminar, aoFalhar });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    backend = new BackendFalso();
    emulador = new EmuladorFalso({} as EstiloEmulador, {} as OuvintesEmulador);
  });

  it('abre o perfil no tamanho da tela e mostra a saída', async () => {
    await criar().abrir(PERFIL, TAMANHO_PADRAO);
    expect(backend.sessoes[0]).toMatchObject({
      perfil: 'shell:powershell',
      tamanho: TAMANHO_PADRAO,
    });
    backend.sessao(1).responder('olá ㉿');
    expect(emulador.texto).toBe('olá ㉿');
  });

  it('leva a digitação e o novo tamanho ao shell', async () => {
    const sessao = criar();
    await sessao.abrir(PERFIL, TAMANHO_PADRAO);
    sessao.digitar('dir\r');
    sessao.redimensionar({ colunas: 100, linhas: 30 });
    await vi.waitFor(() => {
      expect(backend.sessao(1).digitado).toBe('dir\r');
    });
    expect(backend.sessao(1).tamanho).toEqual({ colunas: 100, linhas: 30 });
  });

  it('confirma a leitura em lotes, só depois de desenhar', async () => {
    await criar().abrir(PERFIL, TAMANHO_PADRAO);
    backend.sessao(1).responder('x'.repeat(LOTE_CONFIRMACAO - 1));
    expect(backend.sessao(1).confirmados).toBe(0);
    backend.sessao(1).responder('xy');
    expect(backend.sessao(1).confirmados).toBe(LOTE_CONFIRMACAO + 1);
  });

  it('aplica o tamanho que mudou enquanto a sessão abria', async () => {
    let liberar: () => void = () => undefined;
    backend.atrasoAoAbrir = new Promise((resolver) => (liberar = resolver));
    const sessao = criar();
    const abertura = sessao.abrir(PERFIL, TAMANHO_PADRAO);
    sessao.redimensionar({ colunas: 50, linhas: 10 });
    liberar();
    await abertura;
    expect(backend.sessao(1).tamanho).toEqual({ colunas: 50, linhas: 10 });
  });

  it('encerra o shell mesmo se o painel fechar antes de ele abrir', async () => {
    let liberar: () => void = () => undefined;
    backend.atrasoAoAbrir = new Promise((resolver) => (liberar = resolver));
    const sessao = criar();
    const abertura = sessao.abrir(PERFIL, TAMANHO_PADRAO);
    sessao.encerrar();
    liberar();
    await abertura;
    expect(backend.sessao(1).encerrada).toBe(true);
  });

  it('avisa o fim com a duração e para de receber digitação', async () => {
    const sessao = criar();
    await sessao.abrir(PERFIL, TAMANHO_PADRAO);
    backend.sessao(1).terminar(255);
    expect(aoTerminar).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: 255, tipo: 'local' }),
    );
    sessao.digitar('x');
    await Promise.resolve();
    expect(backend.sessao(1).digitado).toBe('');
    expect(sessao.ativa).toBe(false);
  });

  it('diz se o usuário digitou, sem contar as respostas automáticas do emulador', async () => {
    for (const [id, texto, digitou] of [
      [1, '\u001b[1;1R', false],
      [2, 'exit 1\r', true],
    ] as const) {
      const sessao = criar();
      await sessao.abrir(PERFIL, TAMANHO_PADRAO);
      sessao.digitar(texto);
      backend.sessao(id).terminar(1);
      expect(aoTerminar).toHaveBeenLastCalledWith(expect.objectContaining({ digitou }));
    }
  });

  it('não avisa o fim de uma sessão que o usuário fechou', async () => {
    const sessao = criar();
    await sessao.abrir(PERFIL, TAMANHO_PADRAO);
    sessao.encerrar();
    backend.sessao(1).terminar(1);
    expect(aoTerminar).not.toHaveBeenCalled();
  });

  it('repassa a falha ao abrir', async () => {
    backend.falhaAoAbrir = { codigo: 'perfilNaoEncontrado', campo: null, mensagem: 'Sumiu.' };
    await criar().abrir(PERFIL, TAMANHO_PADRAO);
    expect(aoFalhar).toHaveBeenCalledWith(expect.objectContaining({ mensagem: 'Sumiu.' }));
  });
});
