/** Cadastro de um servidor SSH. Quem valida é o Rust; aqui a mensagem vai para o campo certo. */

import type { ServidorSsh } from '@/domain/contrato/ServidorSsh';
import { ehErroApi, mensagemDoErro } from '@/services/portas';
import { botao, criar } from '../dom';
import { grupo } from './campos';
import type { ContextoPreferencias } from './contexto';

export const PORTA_PADRAO = 22;
const PORTA_INVALIDA = 0;

type Campo = Exclude<keyof ServidorSsh, 'id'>;

const CAMPOS: readonly { campo: Campo; rotulo: string; exemplo: string }[] = [
  { campo: 'nome', rotulo: 'Nome', exemplo: 'Homologação' },
  { campo: 'usuario', rotulo: 'Usuário', exemplo: 'deploy' },
  { campo: 'host', rotulo: 'Host', exemplo: 'servidor.empresa.com.br' },
  { campo: 'porta', rotulo: 'Porta', exemplo: String(PORTA_PADRAO) },
  {
    campo: 'chave',
    rotulo: 'Arquivo da chave (opcional)',
    exemplo: 'C:\\Users\\voce\\.ssh\\id_ed25519',
  },
];

/** `voltar` é chamado ao salvar e ao desistir. */
export function formularioDeServidor(
  contexto: ContextoPreferencias,
  original: ServidorSsh | undefined,
  voltar: () => void,
): HTMLElement {
  return new FormularioServidor(contexto, original, voltar).elemento;
}

class FormularioServidor {
  readonly elemento: HTMLElement;
  private readonly campos: ReadonlyMap<Campo, CampoDeTexto>;
  private readonly erroGeral = criar('p', { classe: 'linha-erro', atributos: { role: 'alert' } });

  constructor(
    private readonly contexto: ContextoPreferencias,
    private readonly original: ServidorSsh | undefined,
    private readonly voltar: () => void,
  ) {
    this.campos = new Map(CAMPOS.map((campo) => [campo.campo, campoDeTexto(campo, original)]));
    const titulo = original ? `Editar ${original.nome}` : 'Novo servidor';
    const salvar = criar('button', {
      classe: 'botao botao-principal',
      texto: 'Salvar servidor',
      atributos: { type: 'submit' },
    });
    this.elemento = criar(
      'form',
      {
        atributos: { novalidate: true },
        ao: {
          submit: (evento) => {
            evento.preventDefault();
            void this.salvar();
          },
        },
      },
      grupo(titulo, ...[...this.campos.values()].map(({ elemento }) => elemento)),
      this.erroGeral,
      criar('div', { classe: 'grupo-acoes' }, botao('Voltar', voltar), salvar),
    );
  }

  private async salvar(): Promise<void> {
    for (const { mostrarErro } of this.campos.values()) mostrarErro('');
    this.erroGeral.textContent = '';
    const servidor = this.ler();
    try {
      await this.contexto.gestor.tentar((rascunho) => {
        const posicao = rascunho.servidores.findIndex(({ id }) => id === servidor.id);
        if (posicao === -1) rascunho.servidores.push(servidor);
        else rascunho.servidores[posicao] = servidor;
      });
      this.contexto.aoMudarServidores();
      this.voltar();
    } catch (erro) {
      this.mostrarFalha(erro);
    }
  }

  private ler(): ServidorSsh {
    const valor = (campo: Campo) => this.campos.get(campo)?.entrada.value.trim() ?? '';
    return {
      id: this.original?.id ?? crypto.randomUUID(),
      nome: valor('nome'),
      usuario: valor('usuario'),
      host: valor('host'),
      porta: lerPorta(valor('porta')),
      chave: valor('chave') || null,
    };
  }

  private mostrarFalha(erro: unknown): void {
    const nome = ehErroApi(erro) ? erro.campo?.split('.').at(-1) : undefined;
    const campo = this.campos.get(nome as Campo);
    if (campo) campo.mostrarErro(mensagemDoErro(erro));
    else this.erroGeral.textContent = mensagemDoErro(erro);
  }
}

interface CampoDeTexto {
  readonly entrada: HTMLInputElement;
  readonly elemento: HTMLElement;
  readonly mostrarErro: (mensagem: string) => void;
}

/** Porta vazia é a padrão. Texto inválido vira zero, que o Rust recusa apontando o campo. */
function lerPorta(texto: string): number {
  if (texto === '') return PORTA_PADRAO;
  const porta = Number(texto);
  return Number.isInteger(porta) && porta > 0 && porta <= 65_535 ? porta : PORTA_INVALIDA;
}

function campoDeTexto(
  { campo, rotulo, exemplo }: (typeof CAMPOS)[number],
  original: ServidorSsh | undefined,
): CampoDeTexto {
  const entrada = criar('input', {
    classe: 'campo-texto',
    atributos: {
      type: 'text',
      value: original?.[campo] ?? '',
      placeholder: exemplo,
      'aria-label': rotulo,
      inputmode: campo === 'porta' ? 'numeric' : undefined,
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
    },
  });
  const erro = criar('span', { classe: 'linha-erro' });
  const mostrarErro = (mensagem: string) => {
    erro.textContent = mensagem;
    entrada.setAttribute('aria-invalid', String(mensagem !== ''));
    if (mensagem !== '') entrada.focus();
  };
  const elemento = criar(
    'label',
    { classe: 'campo' },
    criar('span', { classe: 'linha-rotulo', texto: rotulo }),
    entrada,
    erro,
  );
  return { entrada, elemento, mostrarErro };
}
