import { afterEach } from 'vitest';

// O jsdom ainda não abre <dialog> de verdade; isto reproduz só o que a tela usa.
HTMLDialogElement.prototype.showModal = function abrirDialogo(this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function fecharDialogo(
  this: HTMLDialogElement,
  valor?: string,
) {
  if (!this.open) return;
  this.open = false;
  if (valor !== undefined) this.returnValue = valor;
  this.dispatchEvent(new Event('close'));
};
Element.prototype.setPointerCapture = () => undefined;
Element.prototype.releasePointerCapture = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  document.body.replaceChildren();
});
