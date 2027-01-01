import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ESPERA_PARA_SALVAR_MS, GestorConfiguracoes } from '@/services/gestor-configuracoes';
import { configuracoesDeFabrica } from '../apoio/configuracoes';
import { BackendFalso } from '../apoio/falsos';

describe('GestorConfiguracoes', () => {
  let backend: BackendFalso;
  let gestor: GestorConfiguracoes;
  const aoFalhar = vi.fn();
  const ouvinte = vi.fn();

  const mudarFonte = (tamanho: number) => {
    gestor.alterar((rascunho) => {
      rascunho.aparencia.tamanhoFonte = tamanho;
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    backend = new BackendFalso();
    gestor = new GestorConfiguracoes(backend, configuracoesDeFabrica(), aoFalhar);
    gestor.assinar(ouvinte);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('aplica na hora e salva uma vez só depois da última mudança', async () => {
    for (const tamanho of [15, 16, 17]) mudarFonte(tamanho);
    expect(gestor.atual.aparencia.tamanhoFonte).toBe(17);
    expect(ouvinte).toHaveBeenCalledTimes(3);
    expect(backend.salvas).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(ESPERA_PARA_SALVAR_MS);
    expect(backend.salvas.map((salva) => salva.aparencia.tamanhoFonte)).toEqual([17]);
  });

  it('não altera o objeto que já foi entregue', () => {
    const antes = gestor.atual;
    mudarFonte(20);
    expect(antes.aparencia.tamanhoFonte).toBe(14);
  });

  it('salva o que falta antes de a janela fechar', async () => {
    mudarFonte(18);
    await gestor.concluir();
    expect(backend.salvas).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(ESPERA_PARA_SALVAR_MS);
    expect(backend.salvas).toHaveLength(1);
  });

  it('volta ao último valor salvo quando o Rust recusa', async () => {
    const erro = { codigo: 'validacao', campo: 'aparencia.tamanhoFonte', mensagem: 'Recusado.' };
    backend.falhaAoSalvar = erro;
    mudarFonte(99);
    await vi.advanceTimersByTimeAsync(ESPERA_PARA_SALVAR_MS);
    expect(aoFalhar).toHaveBeenCalledWith(erro);
    expect(gestor.atual.aparencia.tamanhoFonte).toBe(14);
    expect(ouvinte).toHaveBeenLastCalledWith(gestor.atual, 'fora');
  });

  it('tentar só aplica o que o Rust aceitar e devolve a recusa a quem pediu', async () => {
    const erro = { codigo: 'validacao', campo: 'versao', mensagem: 'Recusado.' };
    const mudar = (rascunho: { versao: number }) => {
      rascunho.versao = 7;
    };
    backend.falhaAoSalvar = erro;
    await expect(gestor.tentar(mudar)).rejects.toBe(erro);
    expect(gestor.atual.versao).toBe(1);
    expect(aoFalhar).not.toHaveBeenCalled();

    backend.falhaAoSalvar = undefined;
    await gestor.tentar(mudar);
    expect(gestor.atual.versao).toBe(7);
  });

  it('recebe a mudança de outra janela sem salvar de novo', async () => {
    const deFora = configuracoesDeFabrica();
    deFora.aparencia.tamanhoFonte = 22;
    gestor.receber(deFora);
    expect(ouvinte).toHaveBeenLastCalledWith(deFora, 'fora');
    await vi.advanceTimersByTimeAsync(ESPERA_PARA_SALVAR_MS);
    expect(backend.salvas).toHaveLength(0);
  });
});
