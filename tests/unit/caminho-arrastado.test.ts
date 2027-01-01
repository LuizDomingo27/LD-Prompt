import { describe, expect, it } from 'vitest';
import { caminhosParaColar } from '@/domain/caminho-arrastado';

const POWERSHELL = { tipo: 'local', sintaxe: 'powerShell' } as const;
const CMD = { tipo: 'local', sintaxe: 'cmd' } as const;
const BASH = { tipo: 'local', sintaxe: 'posix' } as const;
const WSL = { tipo: 'wsl', sintaxe: 'posix' } as const;

describe('caminho arrastado para o terminal', () => {
  it.each([
    [POWERSHELL, 'C:\\projetos\\ação.txt'],
    [CMD, 'C:\\projetos\\ação.txt'],
    [BASH, '/home/ana/nota-1.txt'],
  ])('um nome simples vai sem aspas: %o', (destino, caminho) => {
    expect(caminhosParaColar([caminho], destino)).toBe(caminho);
  });

  it('vários arquivos ficam separados por espaço', () => {
    expect(caminhosParaColar(['C:\\a.txt', 'C:\\b c.txt'], CMD)).toBe('C:\\a.txt "C:\\b c.txt"');
  });

  it('no PowerShell, o nome do arquivo nunca vira comando', () => {
    expect(caminhosParaColar(['C:\\$(calc).txt'], POWERSHELL)).toBe("'C:\\$(calc).txt'");
    expect(caminhosParaColar(["C:\\d'água;calc.txt"], POWERSHELL)).toBe("'C:\\d''água;calc.txt'");
    // O PowerShell também fecha o texto com as aspas curvas.
    expect(caminhosParaColar(['C:\\a’;calc;‘.txt'], POWERSHELL)).toBe("'C:\\a’’;calc;‘‘.txt'");
  });

  it('no Linux, o nome do arquivo nunca vira comando', () => {
    expect(caminhosParaColar(['/tmp/$(reboot) a'], BASH)).toBe("'/tmp/$(reboot) a'");
    expect(caminhosParaColar(["/tmp/d'água"], BASH)).toBe("'/tmp/d'\\''água'");
  });

  it('no WSL, o caminho do Windows vira o do Linux', () => {
    expect(caminhosParaColar(['C:\\Users\\ana\\a.txt'], WSL)).toBe('/mnt/c/Users/ana/a.txt');
    expect(caminhosParaColar(['D:\\'], WSL)).toBe('/mnt/d/');
    expect(caminhosParaColar(['D:\\meus dados'], WSL)).toBe("'/mnt/d/meus dados'");
    expect(caminhosParaColar(['\\\\wsl.localhost\\kali-linux\\home\\ana'], WSL)).toBe('/home/ana');
    expect(caminhosParaColar(['\\\\wsl$\\kali-linux\\etc\\hosts'], WSL)).toBe('/etc/hosts');
    expect(caminhosParaColar(['\\\\servidor\\pasta'], WSL)).toBe("'\\\\servidor\\pasta'");
  });
});
