import type { Configuracoes } from '@/domain/contrato/Configuracoes';

/** Os mesmos valores de fábrica do Rust (`Configuracoes::default`). */
export function configuracoesDeFabrica(): Configuracoes {
  return {
    versao: 1,
    aparencia: {
      temaId: 'kali-dark',
      acompanharSistema: false,
      fonte: 'Fira Code',
      tamanhoFonte: 14,
      alturaLinha: 100,
      opacidade: 95,
      cursor: 'bloco',
      cursorPiscante: false,
      ocultarAbaUnica: true,
    },
    comportamento: {
      perfilPadrao: null,
      linhasHistorico: 10_000,
      promptKali: true,
      confirmarColagem: true,
      copiarAoSelecionar: false,
      confirmarFechamento: true,
    },
    atalhos: {},
    temas: [],
    servidores: [],
  };
}
