/** Janela do terminal: liga menus, atalhos, abas e preferências. */

import { acaoDoEvento, mapaDeAtalhos, type Acao } from '@/domain/atalhos';
import { caminhosParaColar } from '@/domain/caminho-arrastado';
import { prepararColagem } from '@/domain/colagem';
import type { Configuracoes } from '@/domain/contrato/Configuracoes';
import type { InformacoesSistema } from '@/domain/contrato/InformacoesSistema';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import { paletaDoTerminal, temaEmUso } from '@/domain/temas';
import { GestorConfiguracoes } from '@/services/gestor-configuracoes';
import {
  mensagemDoErro,
  type ArquivosSoltos,
  type Backend,
  type EstiloEmulador,
  type FabricaEmulador,
  type Janela,
  type Sistema,
} from '@/services/portas';
import { registrarFalha } from '@/services/registro-de-falhas';
import { pintarJanela } from './aparencia-janela';
import { AreaTerminal } from './area-terminal';
import { Avisos } from './avisos';
import { BarraBusca } from './barra-busca';
import { BarraMenu } from './barra-menu';
import { BarraTitulo } from './barra-titulo';
import { confirmar, pedirTexto } from './dialogo';
import { criar } from './dom';
import { abrirMenu, fecharMenu, haMenuAberto } from './menu';
import { itensDePerfis, itensDoBotaoDireito, menusDaBarra, type FonteDosMenus } from './menus';
import { abrirPreferencias, type NomeSecao } from './preferencias/janela-preferencias';
import { FAIXA_FONTE } from './preferencias/secao-aparencia';

export interface Dependencias {
  readonly backend: Backend;
  readonly janela: Janela;
  readonly sistema: Sistema;
  readonly informacoes: InformacoesSistema;
  readonly criarEmulador: FabricaEmulador;
}

const TAMANHO_FONTE_ORIGINAL = 14;
const MAXIMO_NOME_ABA = 60;
const SEM_SHELL = 'Nenhum shell foi encontrado nesta máquina.';

export class Aplicacao {
  private readonly avisos = new Avisos();
  private readonly titulo: BarraTitulo;
  private readonly area: AreaTerminal;
  private readonly busca: BarraBusca;
  private readonly menus: FonteDosMenus;
  private readonly acoes: Readonly<Record<Acao, () => void>>;
  private readonly fim = new AbortController();
  private gestor!: GestorConfiguracoes;
  private estilo!: EstiloEmulador;
  private atalhos: ReadonlyMap<string, Acao> = new Map();
  private perfis: readonly ResumoPerfil[] = [];
  private perguntandoFechamento = false;

  constructor(private readonly deps: Dependencias) {
    const { administrador, compilacaoWindows } = deps.informacoes;
    this.titulo = new BarraTitulo(deps.janela, (tarefa) => this.executar(tarefa), administrador);
    this.area = new AreaTerminal({
      backend: deps.backend,
      criarEmulador: deps.criarEmulador,
      estilo: () => this.estilo,
      eventos: {
        aoMudarTitulo: (titulo) => this.titulo.definir(titulo),
        aoEsvaziar: () => this.executar(this.fecharJanela()),
        aoPedirNome: () => this.executar(this.renomearAba()),
        aoPedirPadrao: (dispensar) => this.executar(this.trocarPeloPadrao(dispensar)),
        aoColar: (texto) => this.executar(this.colar(texto)),
        aoTrocarPainel: () => this.busca.fechar(),
        aoSelecionar: (texto) => {
          if (this.gestor.atual.comportamento.copiarAoSelecionar) this.copiar(texto);
        },
        aoAbrirLink: (url) => this.executar(deps.sistema.abrirLink(url)),
        aoPedirMenu: (posicao) => {
          abrirMenu({
            itens: itensDoBotaoDireito(this.menus),
            posicao,
            aoFechar: () => this.focarTerminal(),
          });
        },
      },
    });
    this.busca = new BarraBusca(() => this.focarTerminal());
    this.acoes = this.montarAcoes();
    this.menus = {
      atalhos: () => this.gestor.atual.atalhos,
      perfis: () => this.perfis,
      executar: (acao) => this.acoes[acao](),
      abrirPerfil: (perfil) => this.area.novaAba(perfil),
      abrirServidores: () => this.abrirPreferencias('Servidores SSH'),
      abrirAdministrador:
        compilacaoWindows === null || administrador
          ? undefined
          : () => this.executar(deps.backend.abrirJanelaAdministrador()),
      mostrarSobre: () => this.avisos.mostrar(`LD-Prompt ${deps.informacoes.versao}`),
    };
  }

  async iniciar(raiz: HTMLElement): Promise<void> {
    const { backend, informacoes, janela, sistema } = this.deps;
    const { configuracoes, aviso } = await backend.carregarConfiguracoes();
    this.gestor = new GestorConfiguracoes(backend, configuracoes, (erro) => this.avisarErro(erro));
    this.aplicarConfiguracoes(configuracoes);
    this.gestor.assinar((novas) => this.aplicarConfiguracoes(novas));
    this.montar(raiz);
    this.escutarTeclado();
    this.bloquearMenuDoNavegador();
    sistema.aoMudarTemaDoSistema(() => this.aplicarConfiguracoes(this.gestor.atual));
    await janela.aoPedirFechamento(() => this.executar(this.pedirFechamento()));
    await backend.aoMudarConfiguracoes((novas) => {
      this.gestor.receber(novas);
      this.executar(this.atualizarPerfis());
    });
    await janela.aoSoltarArquivos((arquivos) => this.executar(this.soltarArquivos(arquivos)));
    for (const texto of [aviso, informacoes.aviso]) {
      if (texto !== null) this.avisos.mostrar(texto);
    }
    await this.atualizarPerfis();
    this.novaAba();
  }

  /** Solta os ouvintes da página. */
  encerrar(): void {
    this.fim.abort();
    fecharMenu();
  }

  /** Mostra a falha ao usuário e a guarda no log. */
  avisarErro(erro: unknown): void {
    this.avisos.mostrar(mensagemDoErro(erro), 'erro');
    registrarFalha(this.deps.backend, erro);
  }

  private montar(raiz: HTMLElement): void {
    const barraMenu = new BarraMenu({
      menus: menusDaBarra(this.menus),
      perfis: () => itensDePerfis(this.menus),
      aoCriarAba: () => this.novaAba(),
      aoTerminar: () => this.focarTerminal(),
    });
    const { elemento: area, barra } = this.area;
    area.append(this.busca.elemento);
    raiz.append(
      criar(
        'div',
        { classe: 'janela' },
        this.titulo.elemento,
        barraMenu.elemento,
        criar('main', { classe: 'conteudo' }, barra.elemento, area),
      ),
      this.avisos.elemento,
    );
  }

  private aplicarConfiguracoes(configuracoes: Configuracoes): void {
    const { aparencia, comportamento } = configuracoes;
    const tema = temaEmUso(configuracoes, this.deps.sistema.temaEscuro());
    this.atalhos = mapaDeAtalhos(configuracoes.atalhos);
    this.estilo = {
      aparencia,
      paleta: paletaDoTerminal(tema),
      linhasHistorico: comportamento.linhasHistorico,
    };
    pintarJanela(tema, aparencia.opacidade);
    this.area.aplicarEstilo();
  }

  private montarAcoes(): Record<Acao, () => void> {
    const { area, deps } = this;
    const aba = (posicao: number) => () => area.irParaAba(posicao);
    const emulador = () => area.painel?.emulador;
    return {
      novaAba: () => this.novaAba(),
      novaJanela: () => this.executar(deps.backend.abrirJanela()),
      fecharAba: () => area.fecharAba(),
      sair: () => this.executar(this.pedirFechamento()),
      renomearAba: () => this.executar(this.renomearAba()),
      proximaAba: () => area.avancarAba(1),
      abaAnterior: () => area.avancarAba(-1),
      dividirLadoALado: () => area.dividir('ladoALado'),
      dividirEmpilhado: () => area.dividir('empilhado'),
      fecharPainel: () => area.fecharPainel(),
      painelEsquerda: () => area.irParaPainel('esquerda'),
      painelDireita: () => area.irParaPainel('direita'),
      painelCima: () => area.irParaPainel('cima'),
      painelBaixo: () => area.irParaPainel('baixo'),
      copiar: () => this.copiar(emulador()?.selecao() ?? ''),
      colar: () => this.executar(this.colarDoSistema()),
      selecionarTudo: () => emulador()?.selecionarTudo(),
      limpar: () => emulador()?.limpar(),
      buscar: () => {
        const alvo = emulador();
        if (alvo) this.busca.abrir(alvo);
      },
      aumentarFonte: () => this.mudarFonte((tamanho) => tamanho + 1),
      diminuirFonte: () => this.mudarFonte((tamanho) => tamanho - 1),
      restaurarFonte: () => this.mudarFonte(() => TAMANHO_FONTE_ORIGINAL),
      telaCheia: () => this.executar(deps.janela.alternarTelaCheia()),
      preferencias: () => this.abrirPreferencias(),
      aba1: aba(0),
      aba2: aba(1),
      aba3: aba(2),
      aba4: aba(3),
      aba5: aba(4),
      aba6: aba(5),
      aba7: aba(6),
      aba8: aba(7),
      aba9: aba(8),
    };
  }

  private escutarTeclado(): void {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (haMenuAberto() || haDialogoAberto()) return;
      const acao = acaoDoEvento(evento, this.atalhos);
      if (acao === undefined) return;
      // Antes do terminal: um atalho nunca chega também ao shell.
      evento.preventDefault();
      evento.stopPropagation();
      this.acoes[acao]();
    };
    window.addEventListener('keydown', aoTeclar, { capture: true, signal: this.fim.signal });
  }

  /** O "Atualizar" do navegador recarregaria a página e perderia as sessões abertas. */
  private bloquearMenuDoNavegador(): void {
    const aoPedirMenu = (evento: MouseEvent) => {
      const { target } = evento;
      // Nos campos, o menu tem só recortar, copiar e colar.
      if (!(target instanceof Element && target.matches('input, textarea')))
        evento.preventDefault();
    };
    window.addEventListener('contextmenu', aoPedirMenu, { signal: this.fim.signal });
  }

  private novaAba(): void {
    const { perfilPadrao } = this.gestor.atual.comportamento;
    const padrao = this.perfis.find(({ id }) => id === perfilPadrao);
    const perfil = padrao ?? this.perfis[0];
    if (!perfil) {
      this.avisos.mostrar(SEM_SHELL, 'erro');
      return;
    }
    this.area.novaAba(perfil);
    if (perfilPadrao !== null && !padrao) {
      this.avisos.mostrar(`O perfil padrão não está mais disponível. Aberto: ${perfil.nome}.`);
    }
  }

  private async trocarPeloPadrao(dispensar: () => void): Promise<void> {
    await this.atualizarPerfis();
    this.novaAba();
    if (this.perfis.length > 0) dispensar();
  }

  private async atualizarPerfis(): Promise<void> {
    // O Rust lista a partir do que está salvo.
    await this.gestor.concluir();
    this.perfis = await this.deps.backend.listarPerfis();
  }

  private copiar(texto: string): void {
    if (texto !== '') this.executar(this.deps.sistema.escreverAreaDeTransferencia(texto));
  }

  private async colarDoSistema(): Promise<void> {
    await this.colar(await this.deps.sistema.lerAreaDeTransferencia());
  }

  /** Toda colagem passa por aqui: limpa o texto e pergunta antes de executar várias linhas. */
  private async colar(original: string): Promise<void> {
    const painel = this.area.painel;
    const colagem = prepararColagem(original);
    if (!painel || colagem.texto === '') return;
    const perguntar =
      this.gestor.atual.comportamento.confirmarColagem &&
      colagem.executaSozinha &&
      !painel.emulador.colagemProtegida();
    if (perguntar) {
      const linhas = colagem.linhas === 1 ? '1 linha' : `${colagem.linhas} linhas`;
      const texto = criar('pre', { classe: 'previa-colagem', texto: colagem.texto });
      if (!(await confirmar({ titulo: `Colar ${linhas}?`, acao: 'Colar' }, texto))) return;
    }
    painel.emulador.colar(colagem.texto);
    painel.focar();
  }

  private async soltarArquivos({ caminhos, ponto }: ArquivosSoltos): Promise<void> {
    if (haDialogoAberto()) return;
    this.area.escolherPainelDe(document.elementFromPoint(ponto.x, ponto.y));
    const { painel } = this.area;
    if (!painel) return;
    await this.colar(caminhosParaColar(caminhos, painel.perfil));
    await this.deps.janela.focar();
  }

  private mudarFonte(calcular: (tamanho: number) => number): void {
    this.gestor.alterar(({ aparencia }) => {
      const pedido = calcular(aparencia.tamanhoFonte);
      aparencia.tamanhoFonte = Math.min(FAIXA_FONTE.maximo, Math.max(FAIXA_FONTE.minimo, pedido));
    });
  }

  private async renomearAba(): Promise<void> {
    const campo = { rotulo: 'Nome da aba', valor: this.area.titulo, maximo: MAXIMO_NOME_ABA };
    const nome = await pedirTexto({ titulo: 'Renomear aba', acao: 'Renomear' }, campo);
    if (nome !== undefined) this.area.renomear(nome);
    this.focarTerminal();
  }

  private abrirPreferencias(secao?: NomeSecao): void {
    const dados = {
      gestor: this.gestor,
      perfis: () => this.perfis,
      fontes: this.deps.sistema.fontesInstaladas(),
      aoMudarServidores: () => this.executar(this.atualizarPerfis()),
    };
    const aoFechar = () => this.focarTerminal();
    abrirPreferencias(dados, aoFechar, secao);
  }

  private async pedirFechamento(): Promise<void> {
    if (this.perguntandoFechamento) return;
    const abertas = this.area.sessoesAtivas;
    if (abertas > 1 && this.gestor.atual.comportamento.confirmarFechamento) {
      this.perguntandoFechamento = true;
      const pergunta = { titulo: `Fechar ${abertas} sessões?`, acao: 'Fechar', perigosa: true };
      const explicacao = criar('p', { texto: 'O que estiver rodando nelas será encerrado.' });
      const fechar = await confirmar(pergunta, explicacao);
      this.perguntandoFechamento = false;
      if (!fechar) return;
    }
    await this.fecharJanela();
  }

  private async fecharJanela(): Promise<void> {
    await this.gestor.concluir();
    await this.deps.janela.destruir();
  }

  private focarTerminal(): void {
    if (!haDialogoAberto()) this.area.painel?.focar();
  }

  private executar(tarefa: Promise<void>): void {
    tarefa.catch((erro: unknown) => this.avisarErro(erro));
  }
}

function haDialogoAberto(): boolean {
  return document.querySelector('dialog[open]') !== null;
}
