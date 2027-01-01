/** Escreve o caminho de um arquivo solto no terminal do jeito que cada shell o lê inteiro. */

import type { ResumoPerfil } from './contrato/ResumoPerfil';
import type { SintaxeShell } from './contrato/SintaxeShell';

type Destino = Pick<ResumoPerfil, 'tipo' | 'sintaxe'>;

const DO_WINDOWS = /^[\p{L}\p{N}_:\\./-]+$/u;

/** Caminhos que nenhum caractere especial atrapalha: vão como estão. */
const DISPENSA_ASPAS: Readonly<Record<SintaxeShell, RegExp>> = {
  powerShell: DO_WINDOWS,
  cmd: DO_WINDOWS,
  posix: /^[\p{L}\p{N}_:./@%+,=-]+$/u,
};

/** O nome do arquivo é escolhido por quem o criou: entre aspas, ele não vira comando. */
const COM_ASPAS: Readonly<Record<SintaxeShell, (caminho: string) => string>> = {
  // O PowerShell trata as aspas curvas como as retas.
  powerShell: (caminho) => `'${caminho.replace(/['\u2018-\u201b]/g, '$&$&')}'`,
  // O Windows não aceita aspas duplas em nome de arquivo.
  cmd: (caminho) => `"${caminho}"`,
  posix: (caminho) => `'${caminho.replaceAll("'", String.raw`'\''`)}'`,
};

const DISCO = /^([a-z]):/i;
const PASTA_DO_LINUX = /^\\\\wsl(?:\$|\.localhost)\\[^\\]+/i;

export function caminhosParaColar(caminhos: readonly string[], destino: Destino): string {
  const { tipo, sintaxe } = destino;
  return caminhos
    .map((caminho) => (tipo === 'wsl' ? caminhoNoLinux(caminho) : caminho))
    .map((caminho) =>
      DISPENSA_ASPAS[sintaxe].test(caminho) ? caminho : COM_ASPAS[sintaxe](caminho),
    )
    .join(' ');
}

/** Os discos ficam em `/mnt`, o padrão do WSL. Pasta de rede não tem equivalente: vai como está. */
function caminhoNoLinux(caminho: string): string {
  if (DISCO.test(caminho)) {
    return caminho
      .replace(DISCO, (_, letra: string) => `/mnt/${letra.toLowerCase()}`)
      .replaceAll('\\', '/');
  }
  if (PASTA_DO_LINUX.test(caminho)) {
    return caminho.replace(PASTA_DO_LINUX, '').replaceAll('\\', '/') || '/';
  }
  return caminho;
}
