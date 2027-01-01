/** Busca dentro do terminal em que foi aberta. */

import type { Emulador } from '@/services/portas';
import { criar } from './dom';
import { botaoDeIcone } from './icones';

type SentidoBusca = Parameters<Emulador['buscar']>[1];

export class BarraBusca {
  private readonly resultado = criar('span', {
    classe: 'busca-resultado',
    atributos: { role: 'status' },
  });
  private readonly campo = criar('input', {
    classe: 'campo-texto',
    atributos: {
      type: 'search',
      placeholder: 'Buscar',
      'aria-label': 'Buscar no terminal',
      autocomplete: 'off',
      spellcheck: 'false',
    },
    ao: {
      input: () => this.buscar('proximo'),
      keydown: (evento) => {
        if (evento.key === 'Enter') this.buscar(evento.shiftKey ? 'anterior' : 'proximo');
        else if (evento.key === 'Escape') this.fechar();
        else return;
        evento.preventDefault();
      },
    },
  });
  readonly elemento = criar(
    'search',
    { classe: 'barra-busca', atributos: { hidden: true } },
    this.campo,
    this.resultado,
    botaoDeIcone('Ocorrência anterior', 'setaCima', () => this.buscar('anterior')),
    botaoDeIcone('Próxima ocorrência', 'seta', () => this.buscar('proximo')),
    botaoDeIcone('Fechar busca', 'fechar', () => this.fechar()),
  );
  private emulador: Emulador | undefined;

  constructor(private readonly aoFechar: () => void) {}

  abrir(emulador: Emulador): void {
    this.emulador = emulador;
    this.elemento.hidden = false;
    const sugestao = emulador.selecao();
    if (sugestao !== '') this.campo.value = sugestao;
    this.campo.focus();
    this.campo.select();
  }

  fechar(): void {
    if (this.elemento.hidden) return;
    this.elemento.hidden = true;
    this.resultado.textContent = '';
    this.emulador?.encerrarBusca();
    this.emulador = undefined;
    this.aoFechar();
  }

  private buscar(sentido: SentidoBusca): void {
    const encontrou = this.emulador?.buscar(this.campo.value, sentido) ?? false;
    const avisar = this.campo.value !== '' && !encontrou;
    this.resultado.textContent = avisar ? 'Nada encontrado' : '';
  }
}
