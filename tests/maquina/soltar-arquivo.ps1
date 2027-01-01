# Arrasta um arquivo de uma janela pequena ate um ponto da tela, com o mouse de verdade.
# A janela pequena fica sobre a de destino, e o mouse so aperta se ela estiver mesmo embaixo dele:
# um clique fora do lugar nunca chega a outro programa. Responde se o arquivo foi aceito.
param([string]$Arquivo, [int]$X, [int]$Y)
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public class Origem : Form
{
    const uint Apertar = 2, Soltar = 4;
    const int Lado = 40, Distancia = 140, Passos = 10, Pausa = 30, Tentativas = 100;
    readonly Point destino;
    bool aceito;

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [DllImport("user32.dll")]
    static extern System.IntPtr WindowFromPoint(Point ponto);

    [DllImport("user32.dll")]
    static extern void mouse_event(uint acao, int x, int y, uint dados, System.UIntPtr extra);

    Origem(string arquivo, Point destino)
    {
        this.destino = destino;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Bounds = new Rectangle(destino.X - Distancia, destino.Y - Distancia, Lado, Lado);
        TopMost = true;
        GiveFeedback += (quem, retorno) => aceito |= retorno.Effect == DragDropEffects.Copy;
        MouseDown += (quem, botao) =>
        {
            DoDragDrop(new DataObject(DataFormats.FileDrop, new[] { arquivo }), DragDropEffects.Copy);
            Close();
        };
        Shown += (quem, nada) =>
        {
            System.IntPtr janela = Handle;
            var centro = new Point(Left + Lado / 2, Top + Lado / 2);
            new Thread(() => Arrastar(janela, centro)).Start();
        };
    }

    void Arrastar(System.IntPtr janela, Point centro)
    {
        if (!Alcancar(janela, centro))
        {
            BeginInvoke(new MethodInvoker(Close));
            return;
        }
        mouse_event(Apertar, 0, 0, 0, System.UIntPtr.Zero);
        for (int passo = 1; passo <= Passos; passo++)
        {
            Thread.Sleep(Pausa);
            int resto = Passos - passo;
            Cursor.Position = new Point(destino.X - resto, destino.Y - resto);
        }
        Thread.Sleep(Pausa);
        mouse_event(Soltar, 0, 0, 0, System.UIntPtr.Zero);
    }

    static bool Alcancar(System.IntPtr janela, Point centro)
    {
        for (int tentativa = 0; tentativa < Tentativas; tentativa++)
        {
            Cursor.Position = centro;
            Thread.Sleep(Pausa);
            if (WindowFromPoint(Cursor.Position) == janela) return true;
        }
        return false;
    }

    public static bool Levar(string arquivo, int x, int y)
    {
        SetProcessDPIAware();
        Point antes = Cursor.Position;
        using (var origem = new Origem(arquivo, new Point(x, y)))
        {
            Application.Run(origem);
            Cursor.Position = antes;
            return origem.aceito;
        }
    }
}
'@
[Origem]::Levar($Arquivo, $X, $Y)
