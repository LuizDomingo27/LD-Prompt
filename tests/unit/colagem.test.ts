import { describe, expect, it } from 'vitest';
import { prepararColagem } from '@/domain/colagem';

describe('prepararColagem', () => {
  it('mantém texto comum, acentos e tabulação', () => {
    expect(prepararColagem('git commit -m\t"ação ㉿"')).toEqual({
      texto: 'git commit -m\t"ação ㉿"',
      linhas: 1,
      executaSozinha: false,
    });
  });

  it('remove controles que poderiam fingir o fim da colagem protegida', () => {
    expect(prepararColagem('ls\u001b[201~\u0007\u009b31m;rm').texto).toBe('ls[201~31m;rm');
  });

  it('percebe quando a colagem executaria um comando sozinha', () => {
    expect(prepararColagem('ls\n')).toMatchObject({ linhas: 1, executaSozinha: true });
    expect(prepararColagem('cd /tmp\r\nls')).toMatchObject({ linhas: 2, executaSozinha: true });
  });

  it('aceita texto vazio', () => {
    expect(prepararColagem('')).toEqual({ texto: '', linhas: 0, executaSozinha: false });
  });
});
