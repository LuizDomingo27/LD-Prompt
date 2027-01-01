import { describe, expect, it } from 'vitest';
import { fontesInstaladas } from '@/infrastructure/fontes';

describe('fontesInstaladas', () => {
  it('lista a fonte do aplicativo e só as que mudam a largura do texto', () => {
    const medir = (fonte: string) => {
      if (fonte.includes('"Consolas"')) return 50;
      return fonte.endsWith('serif') ? 70 : 60;
    };
    expect(fontesInstaladas(medir)).toEqual(['Fira Code', 'Consolas']);
  });

  it('reconhece a fonte que é a própria reserva monoespaçada do sistema', () => {
    const medir = (fonte: string) => {
      if (fonte.includes('"DejaVu Sans Mono"')) return 60;
      return fonte.endsWith('serif') ? 70 : 60;
    };
    expect(fontesInstaladas(medir)).toContain('DejaVu Sans Mono');
  });
});
