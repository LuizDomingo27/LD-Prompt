import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Avisos } from '@/presentation/avisos';

describe('Avisos', () => {
  let avisos: Avisos;
  beforeEach(() => {
    vi.useFakeTimers();
    avisos = new Avisos();
    document.body.append(avisos.elemento);
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const textos = () => screen.queryAllByRole('status').map((aviso) => aviso.textContent);

  it('some sozinho, mas espera enquanto o mouse está em cima', () => {
    avisos.mostrar('Tema salvo.');
    fireEvent.pointerEnter(screen.getByRole('status'));
    vi.advanceTimersByTime(60_000);
    expect(textos()).toEqual(['Tema salvo.']);
    fireEvent.pointerLeave(screen.getByRole('status'));
    vi.advanceTimersByTime(10_000);
    expect(textos()).toEqual([]);
  });

  it('não repete o mesmo aviso nem cobre a tela com muitos', () => {
    for (const mensagem of ['um', 'dois', 'dois', 'três', 'quatro']) avisos.mostrar(mensagem);
    expect(textos()).toEqual(['dois', 'três', 'quatro']);
  });

  it('pode ser dispensado, e o erro é anunciado como alerta', () => {
    avisos.mostrar('Disco cheio.', 'erro');
    expect(screen.getByRole('alert').textContent).toBe('Disco cheio.');
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar aviso' }));
    vi.advanceTimersByTime(1_000);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
