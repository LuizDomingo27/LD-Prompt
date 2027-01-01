import { describe, expect, it } from 'vitest';
import {
  acaoDoEvento,
  conferirAtalho,
  descreverTeclas,
  mapaDeAtalhos,
  teclasDaAcao,
  teclasDoEvento,
} from '@/domain/atalhos';

function tecla(key: string, modificadores: Partial<KeyboardEventInit> = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, ...modificadores });
}

describe('teclasDoEvento', () => {
  it.each([
    [tecla('T', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+T'],
    [tecla('t', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+T'],
    [tecla('ArrowLeft', { altKey: true }), 'Alt+Esquerda'],
    [tecla('PageDown', { ctrlKey: true }), 'Ctrl+PageDown'],
    [tecla('F11'), 'F11'],
    [tecla(',', { ctrlKey: true }), 'Ctrl+,'],
  ])('escreve a combinação por extenso', (evento, esperado) => {
    expect(teclasDoEvento(evento)).toBe(esperado);
  });

  it('trata + e = como a mesma tecla de zoom, com ou sem Shift', () => {
    expect(teclasDoEvento(tecla('+', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl++');
    expect(teclasDoEvento(tecla('=', { ctrlKey: true }))).toBe('Ctrl++');
  });

  it('não reage a modificador sozinho nem ao AltGr, que escreve símbolos no teclado ABNT', () => {
    expect(teclasDoEvento(tecla('Control', { ctrlKey: true }))).toBeUndefined();
    const altGr = tecla('/', { ctrlKey: true, altKey: true, modifierAltGraph: true });
    expect(teclasDoEvento(altGr)).toBeUndefined();
  });
});

describe('mapaDeAtalhos', () => {
  it('traz os atalhos do Kali', () => {
    const mapa = mapaDeAtalhos({});
    expect(mapa.get('Ctrl+Shift+T')).toBe('novaAba');
    expect(mapa.get('Ctrl+Shift+R')).toBe('dividirLadoALado');
    expect(mapa.get('Ctrl+Shift+D')).toBe('dividirEmpilhado');
    expect(mapa.get('Ctrl+Shift+E')).toBe('fecharPainel');
    expect(mapa.get('Alt+3')).toBe('aba3');
  });

  it('a escolha do usuário substitui a de fábrica, e vazio desliga', () => {
    const mapa = mapaDeAtalhos({ novaAba: 'Ctrl+Shift+Y', copiar: '' });
    expect(mapa.get('Ctrl+Shift+Y')).toBe('novaAba');
    expect(mapa.has('Ctrl+Shift+T')).toBe(false);
    expect(mapa.has('Ctrl+Shift+C')).toBe(false);
  });

  it('ignora ação desconhecida vinda do arquivo', () => {
    expect(mapaDeAtalhos({ formatarDisco: 'F2' }).has('F2')).toBe(false);
  });
});

describe('acaoDoEvento', () => {
  it('acha a ação pelas teclas', () => {
    const evento = tecla('T', { ctrlKey: true, shiftKey: true });
    expect(acaoDoEvento(evento, mapaDeAtalhos({}))).toBe('novaAba');
    expect(acaoDoEvento(tecla('a'), mapaDeAtalhos({}))).toBeUndefined();
  });
});

describe('conferirAtalho', () => {
  it('aceita combinação livre e a própria combinação atual', () => {
    expect(conferirAtalho('novaAba', 'Ctrl+Shift+Y', {})).toBeUndefined();
    expect(conferirAtalho('novaAba', 'Ctrl+Shift+T', {})).toBeUndefined();
  });

  it('diz qual ação já usa a combinação', () => {
    expect(conferirAtalho('novaAba', 'Ctrl+Shift+C', {})).toBe('Já usado por "Copiar".');
  });

  it.each(['Ctrl+C', 'Alt+B', 'Ctrl+D'])('protege as teclas do shell: %s', (teclas) => {
    expect(conferirAtalho('novaAba', teclas, {})).toMatch(/shell/);
  });

  it('exige um modificador, menos nas teclas de função', () => {
    expect(conferirAtalho('novaAba', 'T', {})).toMatch(/Ctrl ou Alt/);
    expect(conferirAtalho('novaAba', 'Shift+T', {})).toMatch(/Ctrl ou Alt/);
    expect(conferirAtalho('novaAba', 'F5', {})).toBeUndefined();
  });
});

describe('apresentação', () => {
  it('mostra as teclas da ação e separa para desenhar', () => {
    expect(teclasDaAcao('copiar', {})).toBe('Ctrl+Shift+C');
    expect(teclasDaAcao('copiar', { copiar: '' })).toBe('');
    expect(descreverTeclas('Ctrl+Shift+C')).toEqual(['Ctrl', 'Shift', 'C']);
    expect(descreverTeclas('Ctrl++')).toEqual(['Ctrl', '+']);
    expect(descreverTeclas('')).toEqual([]);
  });
});
