import { describe, expect, it, vi } from 'vitest';
import { FilaEscrita, TAMANHO_MAXIMO_ENVIO } from '@/services/fila-escrita';

function envioControlado() {
  const enviados: string[] = [];
  const liberar: (() => void)[] = [];
  const enviar = (texto: string) => {
    enviados.push(texto);
    return new Promise<void>((resolver) => liberar.push(resolver));
  };
  const proximo = async () => {
    liberar.shift()?.();
    await vi.waitFor(() => undefined);
    await Promise.resolve();
  };
  return { enviados, enviar, proximo };
}

describe('FilaEscrita', () => {
  it('guarda o que foi digitado antes de a sessão abrir', async () => {
    const fila = new FilaEscrita(vi.fn());
    fila.enfileirar('l');
    fila.enfileirar('s');
    const { enviados, enviar } = envioControlado();
    fila.iniciar(enviar);
    await vi.waitFor(() => {
      expect(enviados).toEqual(['ls']);
    });
  });

  it('nunca envia duas vezes ao mesmo tempo, para as teclas não trocarem de ordem', async () => {
    const fila = new FilaEscrita(vi.fn());
    const { enviados, enviar, proximo } = envioControlado();
    fila.iniciar(enviar);
    fila.enfileirar('a');
    fila.enfileirar('b');
    fila.enfileirar('c');
    expect(enviados).toEqual(['a']);
    await proximo();
    expect(enviados).toEqual(['a', 'bc']);
  });

  it('divide colagem grande sem partir um caractere ao meio', async () => {
    const fila = new FilaEscrita(vi.fn());
    const enviados: string[] = [];
    fila.iniciar((texto) => {
      enviados.push(texto);
      return Promise.resolve();
    });
    const texto = 'a'.repeat(TAMANHO_MAXIMO_ENVIO - 1) + '😀' + 'b';
    fila.enfileirar(texto);
    await vi.waitFor(() => {
      expect(enviados.join('')).toBe(texto);
    });
    expect(enviados).toHaveLength(2);
    for (const parte of enviados) expect(parte.isWellFormed()).toBe(true);
  });

  it('avisa a falha uma vez e para de enviar', async () => {
    const aoFalhar = vi.fn();
    const enviar = vi.fn().mockRejectedValue({ codigo: 'interno', mensagem: 'caiu' });
    const fila = new FilaEscrita(aoFalhar);
    fila.iniciar(enviar);
    fila.enfileirar('a');
    await vi.waitFor(() => {
      expect(aoFalhar).toHaveBeenCalledOnce();
    });
    fila.enfileirar('b');
    expect(enviar).toHaveBeenCalledOnce();
  });
});
