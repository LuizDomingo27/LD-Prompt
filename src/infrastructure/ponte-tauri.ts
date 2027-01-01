/** Chamadas ao núcleo em Rust. Os nomes são os dos comandos em `comandos.rs`. */

import { Channel, invoke, type InvokeArgs } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import type { Configuracoes } from '@/domain/contrato/Configuracoes';
import type { FimSessao } from '@/domain/contrato/FimSessao';
import type { InformacoesSistema } from '@/domain/contrato/InformacoesSistema';
import type { LeituraConfiguracoes } from '@/domain/contrato/LeituraConfiguracoes';
import type { ResumoPerfil } from '@/domain/contrato/ResumoPerfil';
import type { Backend, MensagemSessao, Tamanho } from '@/services/portas';

const EVENTO_CONFIGURACOES = 'configuracoes-alteradas';

/** Comando que só confirma que terminou. */
function executar(comando: string, argumentos?: InvokeArgs): Promise<void> {
  return invoke(comando, argumentos);
}

export class BackendTauri implements Backend {
  informacoes() {
    return invoke<InformacoesSistema>('informacoes_sistema');
  }

  carregarConfiguracoes() {
    return invoke<LeituraConfiguracoes>('carregar_configuracoes');
  }

  salvarConfiguracoes(configuracoes: Configuracoes) {
    return executar('salvar_configuracoes', { configuracoes });
  }

  aoMudarConfiguracoes(ouvinte: (configuracoes: Configuracoes) => void) {
    return getCurrentWebviewWindow().listen<Configuracoes>(EVENTO_CONFIGURACOES, (evento) =>
      ouvinte(evento.payload),
    );
  }

  listarPerfis() {
    return invoke<ResumoPerfil[]>('listar_perfis');
  }

  abrirSessao(perfil: string, tamanho: Tamanho, aoReceber: (mensagem: MensagemSessao) => void) {
    const saida = new Channel<ArrayBuffer | FimSessao>((mensagem) =>
      aoReceber('codigo' in mensagem ? mensagem : new Uint8Array(mensagem)),
    );
    return invoke<number>('abrir_sessao', { perfil, tamanho, saida });
  }

  escrever(id: number, texto: string) {
    return executar('escrever_sessao', { id, texto });
  }

  redimensionar(id: number, tamanho: Tamanho) {
    return executar('redimensionar_sessao', { id, tamanho });
  }

  confirmarLeitura(id: number, bytes: number) {
    return executar('confirmar_leitura', { id, bytes });
  }

  encerrar(id: number) {
    return executar('encerrar_sessao', { id });
  }

  abrirJanela() {
    return executar('abrir_janela');
  }

  abrirJanelaAdministrador() {
    return executar('abrir_janela_administrador');
  }

  registrarFalha(mensagem: string) {
    return executar('registrar_falha', { mensagem });
  }
}
