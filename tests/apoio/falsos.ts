import type { Configuracoes } from '@/domain/contrato/Configuracoes';
import type { InformacoesSistema } from '@/domain/contrato/InformacoesSistema';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type {
  ArquivosSoltos,
  Backend,
  Cancelar,
  Emulador,
  EstiloEmulador,
  Janela,
  MensagemSessao,
  OuvintesEmulador,
  Sistema,
  Tamanho,
} from '@/services/portas';
import { configuracoesDeFabrica } from './configuracoes';

export const TAMANHO_PADRAO: Tamanho = { colunas: 80, linhas: 24 };
export const PERFIS: ResumoPerfil[] = [
  { id: 'shell:powershell', nome: 'PowerShell', tipo: 'local', sintaxe: 'powerShell' },
  { id: 'wsl:kali-linux', nome: 'kali-linux', tipo: 'wsl', sintaxe: 'posix' },
  { id: 'ssh:srv-1', nome: 'Homologação', tipo: 'ssh', sintaxe: 'posix' },
];

export interface SessaoFalsa {
  id: number;
  perfil: string;
  digitado: string;
  tamanho: Tamanho;
  confirmados: number;
  encerrada: boolean;
  responder(texto: string): void;
  terminar(codigo: number): void;
}

/** Backend em memória: o teste faz o papel dos shells. */
export class BackendFalso implements Backend {
  configuracoes = configuracoesDeFabrica();
  aviso: string | null = null;
  sistema: InformacoesSistema = {
    versao: '9.9.9',
    compilacaoWindows: null,
    administrador: false,
    aviso: null,
  };
  perfis = PERFIS;
  sessoes: SessaoFalsa[] = [];
  salvas: Configuracoes[] = [];
  janelasAbertas = 0;
  janelasDeAdministrador = 0;
  falhas: string[] = [];
  falhaAoSalvar: unknown;
  falhaAoAbrir: unknown;
  falhaAoRedimensionar: unknown;
  falhaAoCarregar: unknown;
  /** Segura a resposta de `abrirSessao` até ser resolvida. */
  atrasoAoAbrir: Promise<void> = Promise.resolve();
  avisarOutraJanela: (configuracoes: Configuracoes) => void = () => undefined;

  informacoes() {
    return Promise.resolve(this.sistema);
  }

  carregarConfiguracoes() {
    if (this.falhaAoCarregar !== undefined) return rejeitar(this.falhaAoCarregar);
    const configuracoes = structuredClone(this.configuracoes);
    return Promise.resolve({ configuracoes, aviso: this.aviso });
  }

  salvarConfiguracoes(configuracoes: Configuracoes) {
    if (this.falhaAoSalvar !== undefined) return rejeitar(this.falhaAoSalvar);
    this.salvas.push(structuredClone(configuracoes));
    return Promise.resolve();
  }

  aoMudarConfiguracoes(ouvinte: (configuracoes: Configuracoes) => void): Promise<Cancelar> {
    this.avisarOutraJanela = ouvinte;
    return Promise.resolve(() => undefined);
  }

  listarPerfis() {
    return Promise.resolve(this.perfis);
  }

  async abrirSessao(perfil: string, tamanho: Tamanho, aoReceber: (m: MensagemSessao) => void) {
    await this.atrasoAoAbrir;
    if (this.falhaAoAbrir !== undefined) return rejeitar(this.falhaAoAbrir);
    const sessao: SessaoFalsa = {
      id: this.sessoes.length + 1,
      perfil,
      tamanho,
      digitado: '',
      confirmados: 0,
      encerrada: false,
      responder: (texto) => {
        aoReceber(new TextEncoder().encode(texto));
      },
      terminar: (codigo) => {
        aoReceber({ codigo });
      },
    };
    this.sessoes.push(sessao);
    return sessao.id;
  }

  async escrever(id: number, texto: string) {
    await Promise.resolve();
    this.sessao(id).digitado += texto;
  }

  redimensionar(id: number, tamanho: Tamanho) {
    if (this.falhaAoRedimensionar !== undefined) return rejeitar(this.falhaAoRedimensionar);
    this.sessao(id).tamanho = tamanho;
    return Promise.resolve();
  }

  confirmarLeitura(id: number, bytes: number) {
    this.sessao(id).confirmados += bytes;
    return Promise.resolve();
  }

  encerrar(id: number) {
    this.sessao(id).encerrada = true;
    return Promise.resolve();
  }

  abrirJanela() {
    this.janelasAbertas += 1;
    return Promise.resolve();
  }

  abrirJanelaAdministrador() {
    this.janelasDeAdministrador += 1;
    return Promise.resolve();
  }

  registrarFalha(mensagem: string) {
    this.falhas.push(mensagem);
    return Promise.resolve();
  }

  sessao(id: number): SessaoFalsa {
    const sessao = this.sessoes[id - 1];
    if (!sessao) throw new Error(`sessão ${id} não existe`);
    return sessao;
  }
}

/** O Tauri rejeita com o objeto de erro do Rust, que não é um `Error`. */
function rejeitar(motivo: unknown): Promise<never> {
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- imita o Tauri
  return Promise.reject(motivo);
}

/** Emulador sem desenho: guarda o texto e deixa o teste digitar. */
export class EmuladorFalso implements Emulador {
  static criados: EmuladorFalso[] = [];
  texto = '';
  colado: string[] = [];
  selecionado = '';
  protegida = false;
  focado = 0;
  descartado = false;
  limpo = false;
  buscas: string[] = [];
  encontra = true;
  private elemento: HTMLElement | undefined;

  constructor(
    public estilo: EstiloEmulador,
    readonly ouvintes: OuvintesEmulador,
  ) {
    EmuladorFalso.criados.push(this);
  }

  montar(elemento: HTMLElement) {
    elemento.dataset['montado'] = 'sim';
    elemento.tabIndex = -1;
    this.elemento = elemento;
    return TAMANHO_PADRAO;
  }
  escrever(dados: Uint8Array | string, aoDesenhar?: () => void) {
    this.texto += typeof dados === 'string' ? dados : new TextDecoder().decode(dados);
    aoDesenhar?.();
  }
  colar(texto: string) {
    this.colado.push(texto);
  }
  colagemProtegida() {
    return this.protegida;
  }
  aplicarEstilo(estilo: EstiloEmulador) {
    this.estilo = estilo;
  }
  ajustarAoEspaco() {
    return undefined;
  }
  focar() {
    this.focado += 1;
    this.elemento?.focus();
  }
  selecao() {
    return this.selecionado;
  }
  selecionarTudo() {
    this.selecionado = this.texto;
  }
  limpar() {
    this.limpo = true;
  }
  buscar(termo: string, sentido: 'proximo' | 'anterior') {
    this.buscas.push(`${sentido}:${termo}`);
    return this.encontra;
  }
  encerrarBusca() {
    this.buscas.push('fim');
  }
  descartar() {
    this.descartado = true;
  }
}

export class JanelaFalsa implements Janela {
  titulo = '';
  chamadas: string[] = [];
  pedirFechamento: () => void = () => undefined;
  soltarArquivos: (arquivos: ArquivosSoltos) => void = () => undefined;

  definirTitulo(titulo: string) {
    this.titulo = titulo;
    return Promise.resolve();
  }
  minimizar() {
    return this.anotar('minimizar');
  }
  alternarMaximizada() {
    return this.anotar('alternarMaximizada');
  }
  alternarTelaCheia() {
    return this.anotar('alternarTelaCheia');
  }
  fechar() {
    this.pedirFechamento();
    return this.anotar('fechar');
  }
  destruir() {
    return this.anotar('destruir');
  }
  aoPedirFechamento(ouvinte: () => void) {
    this.pedirFechamento = ouvinte;
    return Promise.resolve();
  }
  focar() {
    return this.anotar('focar');
  }
  aoSoltarArquivos(ouvinte: (arquivos: ArquivosSoltos) => void) {
    this.soltarArquivos = ouvinte;
    return Promise.resolve();
  }
  private anotar(chamada: string) {
    this.chamadas.push(chamada);
    return Promise.resolve();
  }
}

export class SistemaFalso implements Sistema {
  areaDeTransferencia = '';
  links: string[] = [];
  escuro = true;
  mudarTema: () => void = () => undefined;

  lerAreaDeTransferencia() {
    return Promise.resolve(this.areaDeTransferencia);
  }
  escreverAreaDeTransferencia(texto: string) {
    this.areaDeTransferencia = texto;
    return Promise.resolve();
  }
  abrirLink(url: string) {
    this.links.push(url);
    return Promise.resolve();
  }
  fontesInstaladas() {
    return ['Fira Code', 'Consolas'];
  }
  temaEscuro() {
    return this.escuro;
  }
  aoMudarTemaDoSistema(ouvinte: () => void) {
    this.mudarTema = ouvinte;
  }
}
