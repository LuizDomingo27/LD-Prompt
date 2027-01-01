/** Abre o aplicativo. Se algo falhar, mostra uma janela que se explica e pode ser fechada. */

import type { FabricaEmulador, Janela } from '@/services/portas';
import { registrarFalha } from '@/services/registro-de-falhas';
import { Aplicacao, type Dependencias } from './aplicacao';
import { botao, criar } from './dom';

export interface RecursosPartida extends Omit<Dependencias, 'criarEmulador' | 'informacoes'> {
  readonly fabrica: (compilacaoWindows: number | null) => FabricaEmulador;
}

export async function iniciarAplicacao(
  raiz: HTMLElement,
  { fabrica, ...recursos }: RecursosPartida,
): Promise<void> {
  try {
    const informacoes = await recursos.backend.informacoes();
    const criarEmulador = fabrica(informacoes.compilacaoWindows);
    const aplicacao = new Aplicacao({ ...recursos, informacoes, criarEmulador });
    window.addEventListener('error', (evento) => aplicacao.avisarErro(evento.error));
    window.addEventListener('unhandledrejection', (evento) => aplicacao.avisarErro(evento.reason));
    await aplicacao.iniciar(raiz);
  } catch (erro) {
    registrarFalha(recursos.backend, erro);
    raiz.replaceChildren(telaDeFalha(recursos.janela));
  }
}

/** A janela é transparente e sem moldura: sem isto, não haveria nada na tela para fechar. */
function telaDeFalha(janela: Janela): HTMLElement {
  const mensagem = 'O LD-Prompt não pôde iniciar. O motivo está no arquivo de log.';
  return criar(
    'main',
    { classe: 'falha-na-partida', atributos: { 'data-tauri-drag-region': 'deep' } },
    criar('p', { texto: mensagem, atributos: { role: 'alert' } }),
    botao('Fechar', () => void janela.destruir()),
  );
}
