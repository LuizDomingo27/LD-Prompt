import { describe, expect, it } from 'vitest';
import {
  contraste,
  destaqueLegivel,
  copiarTema,
  corComOpacidade,
  ehClaro,
  paletaDoTerminal,
  TEMAS_DE_FABRICA,
  temaEmUso,
} from '@/domain/temas';
import { configuracoesDeFabrica } from '../apoio/configuracoes';

const COR = /^#[0-9a-f]{6}$/;

describe('temas de fábrica', () => {
  it('têm identificador único e 16 cores válidas', () => {
    expect(new Set(TEMAS_DE_FABRICA.map((tema) => tema.id)).size).toBe(TEMAS_DE_FABRICA.length);
    for (const tema of TEMAS_DE_FABRICA) {
      expect(tema.cores).toHaveLength(16);
      const todas = [tema.fundo, tema.texto, tema.cursor, tema.selecao, ...tema.cores];
      for (const cor of todas) expect(cor).toMatch(COR);
    }
  });

  it('o primeiro é a paleta oficial Kali-Dark', () => {
    expect(TEMAS_DE_FABRICA[0]).toMatchObject({ id: 'kali-dark', fundo: '#23252e' });
    expect(TEMAS_DE_FABRICA[0]?.cores[2]).toBe('#5ebdab');
    expect(TEMAS_DE_FABRICA[0]?.cores[12]).toBe('#277fff');
  });
});

describe('temaEmUso', () => {
  it('usa o tema escolhido, de fábrica ou do usuário', () => {
    const configuracoes = configuracoesDeFabrica();
    expect(temaEmUso(configuracoes, true).id).toBe('kali-dark');

    const meu = { ...copiarTema(TEMAS_DE_FABRICA[0]!, 'meu-1'), nome: 'Meu' };
    configuracoes.temas = [meu];
    configuracoes.aparencia.temaId = 'meu-1';
    expect(temaEmUso(configuracoes, true).nome).toBe('Meu');
  });

  it('acompanha o sistema quando pedido', () => {
    const configuracoes = configuracoesDeFabrica();
    configuracoes.aparencia.acompanharSistema = true;
    expect(temaEmUso(configuracoes, false).id).toBe('kali-light');
    expect(temaEmUso(configuracoes, true).id).toBe('kali-dark');
  });

  it('volta ao Kali-Dark se o tema escolhido não existe mais', () => {
    const configuracoes = configuracoesDeFabrica();
    configuracoes.aparencia.temaId = 'apagado';
    expect(temaEmUso(configuracoes, true).id).toBe('kali-dark');
  });
});

describe('cores derivadas', () => {
  it('reconhece tema claro e reforça o contraste só nele', () => {
    const claro = TEMAS_DE_FABRICA.find((tema) => tema.id === 'kali-light')!;
    const escuro = TEMAS_DE_FABRICA[0]!;
    expect([ehClaro(claro), ehClaro(escuro)]).toEqual([true, false]);
    expect(paletaDoTerminal(claro).contrasteMinimo).toBe(4.5);
    expect(paletaDoTerminal(escuro).contrasteMinimo).toBe(1);
  });

  it('deixa o fundo do terminal por conta da janela, que é quem aplica a transparência', () => {
    const { cores } = paletaDoTerminal(TEMAS_DE_FABRICA[0]!);
    expect(cores.background).toBe('#23252e00');
    expect(cores.brightBlue).toBe('#277fff');
  });

  it('converte a opacidade em porcentagem', () => {
    expect(corComOpacidade('#23252e', 95)).toBe('rgb(35 37 46 / 95%)');
  });
});

describe('copiarTema', () => {
  it('cria um tema independente do original', () => {
    const original = TEMAS_DE_FABRICA[0]!;
    const copia = copiarTema(original, 'novo');
    copia.cores[0] = '#000000';
    expect(copia).toMatchObject({ id: 'novo', nome: 'Kali Dark (cópia)' });
    expect(original.cores[0]).toBe('#1f2229');
  });
});

describe('destaqueLegivel', () => {
  // Os valores vêm do cálculo de contraste da WCAG 2.2, que pede 4,5 para texto.
  it('escurece o azul do Kali só o bastante para o texto branco', () => {
    const { fundo, texto } = destaqueLegivel('#277fff');
    expect(texto).toBe('#ffffff');
    expect(contraste(fundo, texto)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(fundo, texto)).toBeLessThan(5.2);
  });

  it('usa texto escuro sobre um destaque claro, sem mudar a cor do tema', () => {
    expect(destaqueLegivel('#d6acff')).toEqual({ fundo: '#d6acff', texto: '#000000' });
  });

  it('não mexe no que já é legível', () => {
    expect(destaqueLegivel('#1a3f8a')).toEqual({ fundo: '#1a3f8a', texto: '#ffffff' });
  });

  it('calcula o contraste como a WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('copiarTema', () => {
  it('cabe no limite de nome do Rust mesmo copiando a cópia várias vezes', () => {
    let tema = TEMAS_DE_FABRICA[0]!;
    for (let vez = 1; vez <= 6; vez += 1) tema = copiarTema(tema, `copia-${vez}`);
    expect(tema.nome.length).toBeLessThanOrEqual(40);
    expect(tema.nome).toMatch(/^Kali Dark.*\(cópia\)$/);
  });
});
