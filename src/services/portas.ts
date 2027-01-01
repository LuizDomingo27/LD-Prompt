/** Contratos entre a tela e o que existe fora dela. Os testes usam versões falsas destes. */

import type { Aparencia } from '@/domain/contrato/Aparencia';
import type { Configuracoes } from '@/domain/contrato/Configuracoes';
import type { ErroApi } from '@/domain/contrato/ErroApi';
import type { FimSessao } from '@/domain/contrato/FimSessao';
import type { InformacoesSistema } from '@/domain/contrato/InformacoesSistema';
import type { LeituraConfiguracoes } from '@/domain/contrato/LeituraConfiguracoes';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { PaletaTerminal } from '@/domain/temas';

export interface Tamanho {
  readonly colunas: number;
  readonly linhas: number;
}

export type Cancelar = () => void;
/** Bytes do shell ou, por último, o fim da sessão. */
export type MensagemSessao = Uint8Array | FimSessao;

/** Núcleo em Rust. Toda falha chega como `ErroApi`. */
export interface Backend {
  informacoes(): Promise<InformacoesSistema>;
  carregarConfiguracoes(): Promise<LeituraConfiguracoes>;
  salvarConfiguracoes(configuracoes: Configuracoes): Promise<void>;
  /** Avisa quando outra janela salvou a configuração. */
  aoMudarConfiguracoes(ouvinte: (configuracoes: Configuracoes) => void): Promise<Cancelar>;
  listarPerfis(): Promise<ResumoPerfil[]>;
  abrirSessao(
    perfil: string,
    tamanho: Tamanho,
    aoReceber: (mensagem: MensagemSessao) => void,
  ): Promise<number>;
  escrever(sessao: number, texto: string): Promise<void>;
  redimensionar(sessao: number, tamanho: Tamanho): Promise<void>;
  confirmarLeitura(sessao: number, bytes: number): Promise<void>;
  encerrar(sessao: number): Promise<void>;
  abrirJanela(): Promise<void>;
  /** O Windows pede a confirmação; recusá-la não é uma falha. */
  abrirJanelaAdministrador(): Promise<void>;
  registrarFalha(mensagem: string): Promise<void>;
}

/** Recursos do sistema usados pela janela. */
export interface Sistema {
  lerAreaDeTransferencia(): Promise<string>;
  escreverAreaDeTransferencia(texto: string): Promise<void>;
  abrirLink(url: string): Promise<void>;
  fontesInstaladas(): string[];
  temaEscuro(): boolean;
  aoMudarTemaDoSistema(ouvinte: () => void): void;
}

/** Arquivos que o usuário arrastou de fora, e onde os soltou na página. */
export interface ArquivosSoltos {
  readonly caminhos: readonly string[];
  readonly ponto: { readonly x: number; readonly y: number };
}

export interface Janela {
  definirTitulo(titulo: string): Promise<void>;
  minimizar(): Promise<void>;
  alternarMaximizada(): Promise<void>;
  alternarTelaCheia(): Promise<void>;
  /** Pede o fechamento, passando por `aoPedirFechamento`. */
  fechar(): Promise<void>;
  /** Fecha sem perguntar. */
  destruir(): Promise<void>;
  aoPedirFechamento(ouvinte: () => void): Promise<void>;
  /** Traz a janela para a frente, pronta para digitar. */
  focar(): Promise<void>;
  aoSoltarArquivos(ouvinte: (arquivos: ArquivosSoltos) => void): Promise<void>;
}

export interface EstiloEmulador {
  readonly aparencia: Aparencia;
  readonly paleta: PaletaTerminal;
  readonly linhasHistorico: number;
}

export interface OuvintesEmulador {
  aoDigitar(texto: string): void;
  aoRedimensionar(tamanho: Tamanho): void;
  aoMudarTitulo(titulo: string): void;
  /** O usuário terminou de selecionar com o mouse. */
  aoSelecionar(texto: string): void;
  aoAbrirLink(url: string): void;
}

/** Desenho do terminal (xterm.js). */
export interface Emulador {
  /** Coloca o terminal na página e devolve o tamanho em letras. */
  montar(elemento: HTMLElement): Tamanho;
  escrever(dados: Uint8Array | string, aoDesenhar?: () => void): void;
  colar(texto: string): void;
  /** O shell pediu colagem protegida: várias linhas não executam sozinhas. */
  colagemProtegida(): boolean;
  aplicarEstilo(estilo: EstiloEmulador): void;
  ajustarAoEspaco(): void;
  focar(): void;
  selecao(): string;
  selecionarTudo(): void;
  limpar(): void;
  buscar(termo: string, sentido: 'proximo' | 'anterior'): boolean;
  encerrarBusca(): void;
  descartar(): void;
}

export type FabricaEmulador = (estilo: EstiloEmulador, ouvintes: OuvintesEmulador) => Emulador;

const MENSAGEM_GENERICA = 'Algo deu errado. Tente de novo.';

export function ehErroApi(erro: unknown): erro is ErroApi {
  return typeof erro === 'object' && erro !== null && 'codigo' in erro && 'mensagem' in erro;
}

/** Texto para o usuário. Falha desconhecida não mostra detalhe interno. */
export function mensagemDoErro(erro: unknown): string {
  return ehErroApi(erro) ? erro.mensagem : MENSAGEM_GENERICA;
}
