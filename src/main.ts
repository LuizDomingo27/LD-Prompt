import '@fontsource/fira-code/400.css';
import '@fontsource/fira-code/700.css';
import '@fontsource/cantarell/400.css';
import '@fontsource/cantarell/700.css';
import '@xterm/xterm/css/xterm.css';
import './estilos/base.css';
import './estilos/janela.css';
import './estilos/menus.css';
import './estilos/dialogos.css';
import './estilos/preferencias.css';

import { fabricaDeXterm } from './infrastructure/emulador-xterm';
import { BackendTauri } from './infrastructure/ponte-tauri';
import { JanelaTauri, SistemaTauri } from './infrastructure/sistema-tauri';
import { iniciarAplicacao } from './presentation/partida';

await iniciarAplicacao(document.body, {
  backend: new BackendTauri(),
  janela: new JanelaTauri(),
  sistema: new SistemaTauri(),
  fabrica: fabricaDeXterm,
});
