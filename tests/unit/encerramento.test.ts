import { describe, expect, it } from 'vitest';
import { deveManterPainel, type Encerramento } from '@/domain/encerramento';

const USADO: Encerramento = { codigo: 1, tipo: 'local', duracaoMs: 60_000, digitou: true };

describe('deveManterPainel', () => {
  it('fecha quando o usuário sai do shell', () => {
    expect(deveManterPainel({ ...USADO, codigo: 0 })).toBe(false);
    expect(deveManterPainel({ ...USADO, codigo: 1 })).toBe(false);
    expect(deveManterPainel({ ...USADO, codigo: 0, tipo: 'ssh' })).toBe(false);
  });

  it('fecha quando o usuário sai do servidor, mesmo com o código do último comando', () => {
    expect(deveManterPainel({ ...USADO, codigo: 130, tipo: 'ssh' })).toBe(false);
  });

  it('mantém a mensagem quando o SSH cai', () => {
    expect(deveManterPainel({ ...USADO, codigo: 255, tipo: 'ssh' })).toBe(true);
  });

  it('mantém a mensagem quando o shell nem chegou a abrir, mesmo demorando', () => {
    expect(deveManterPainel({ ...USADO, tipo: 'wsl', duracaoMs: 800 })).toBe(true);
    expect(deveManterPainel({ ...USADO, tipo: 'wsl', digitou: false })).toBe(true);
  });
});
