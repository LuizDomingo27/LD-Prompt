//! Configuração guardada em um arquivo JSON na pasta do usuário.

use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::PathBuf;
use std::sync::Mutex;

use crate::domain::configuracao::Configuracoes;
use crate::domain::erros::{Causa, ErroAplicacao};
use crate::services::configuracoes::{Leitura, RepositorioConfiguracoes};
use crate::shared::travar;

pub const NOME_ARQUIVO: &str = "configuracoes.json";

pub struct ArquivoConfiguracoes {
    caminho: PathBuf,
    /// O que havia no arquivo quando este processo leu ou gravou por último.
    visto: Mutex<Option<Vec<u8>>>,
}

impl ArquivoConfiguracoes {
    pub fn na_pasta(pasta: PathBuf) -> Self {
        Self { caminho: pasta.join(NOME_ARQUIVO), visto: Mutex::default() }
    }
}

impl RepositorioConfiguracoes for ArquivoConfiguracoes {
    fn carregar(&self) -> Leitura {
        self.ler().unwrap_or_else(|erro| {
            log::error!("a configuração não pôde ser lida: {erro}");
            let aviso = "O arquivo de configurações não pôde ser lido. O terminal abriu com os \
                         valores de fábrica, e o arquivo não foi alterado.";
            Leitura { aviso: Some(aviso.into()), ..Leitura::default() }
        })
    }

    fn salvar(&self, configuracoes: &Configuracoes) -> Result<(), ErroAplicacao> {
        // A trava vai até o fim da gravação, para a conferência continuar valendo.
        let mut visto = travar(&self.visto);
        let no_disco = self.conteudo().map_err(falha_ao_salvar)?;
        if no_disco.is_some() && no_disco != *visto {
            return Err(ErroAplicacao::ConfiguracaoMudou);
        }
        let conteudo = serde_json::to_vec_pretty(configuracoes).map_err(falha_ao_salvar)?;
        self.gravar(&conteudo).map_err(falha_ao_salvar)?;
        *visto = Some(conteudo);
        Ok(())
    }
}

fn falha_ao_salvar(erro: impl Into<Causa>) -> ErroAplicacao {
    ErroAplicacao::SalvarConfiguracao(erro.into())
}

fn interpretar(conteudo: &[u8]) -> Result<Configuracoes, Causa> {
    let configuracoes: Configuracoes = serde_json::from_slice(conteudo)?;
    configuracoes.validar()?;
    Ok(configuracoes)
}

impl ArquivoConfiguracoes {
    fn ler(&self) -> std::io::Result<Leitura> {
        let mut visto = travar(&self.visto);
        *visto = None;
        let Some(conteudo) = self.conteudo()? else { return Ok(Leitura::default()) };
        match interpretar(&conteudo) {
            Ok(configuracoes) => {
                *visto = Some(conteudo);
                Ok(Leitura { configuracoes, aviso: None })
            }
            Err(causa) => {
                log::warn!("configuração inválida posta de lado: {causa}");
                self.por_de_lado()
            }
        }
    }

    /// `None` quando o arquivo ainda não existe.
    fn conteudo(&self) -> std::io::Result<Option<Vec<u8>>> {
        match fs::read(&self.caminho) {
            Ok(conteudo) => Ok(Some(conteudo)),
            Err(erro) if erro.kind() == ErrorKind::NotFound => Ok(None),
            Err(erro) => Err(erro),
        }
    }

    /// Guarda o arquivo inválido com outro nome, para o usuário recuperar o que quiser.
    fn por_de_lado(&self) -> std::io::Result<Leitura> {
        fs::rename(&self.caminho, self.com_final("invalido"))?;
        let aviso = format!(
            "O arquivo de configurações estava inválido. Ele foi guardado como \
             {NOME_ARQUIVO}.invalido e o terminal abriu com os valores de fábrica."
        );
        Ok(Leitura { configuracoes: Configuracoes::default(), aviso: Some(aviso) })
    }

    /// Grava em um arquivo ao lado e troca no fim: uma queda de energia não corrompe o atual.
    fn gravar(&self, conteudo: &[u8]) -> std::io::Result<()> {
        if let Some(pasta) = self.caminho.parent() {
            fs::create_dir_all(pasta)?;
        }
        let provisorio = self.com_final("novo");
        let mut arquivo = File::create(&provisorio)?;
        arquivo.write_all(conteudo)?;
        arquivo.sync_all()?;
        drop(arquivo);
        fs::rename(&provisorio, &self.caminho)
    }

    fn com_final(&self, sufixo: &str) -> PathBuf {
        self.caminho.with_extension(format!("json.{sufixo}"))
    }
}

#[cfg(test)]
mod testes {
    use std::path::Path;

    use tempfile::{TempDir, tempdir};

    use super::*;

    fn cenario() -> (TempDir, ArquivoConfiguracoes) {
        let pasta = tempdir().unwrap();
        let arquivo = ArquivoConfiguracoes::na_pasta(pasta.path().join("LD-Prompt"));
        (pasta, arquivo)
    }

    fn gravar(caminho: &Path, conteudo: &str) {
        fs::create_dir_all(caminho.parent().unwrap()).unwrap();
        fs::write(caminho, conteudo).unwrap();
    }

    fn copia_invalida(arquivo: &ArquivoConfiguracoes) -> PathBuf {
        arquivo.caminho.with_extension("json.invalido")
    }

    #[test]
    fn primeira_abertura_usa_os_valores_de_fabrica_sem_aviso() {
        let (_pasta, arquivo) = cenario();
        assert_eq!(arquivo.carregar(), Leitura::default());
    }

    #[test]
    fn devolve_o_que_foi_salvo_e_nao_deixa_sobra() {
        let (_pasta, arquivo) = cenario();
        let mut configuracoes = Configuracoes::default();
        configuracoes.aparencia.tamanho_fonte = 18;
        arquivo.salvar(&Configuracoes::default()).unwrap();
        arquivo.salvar(&configuracoes).unwrap();

        assert_eq!(arquivo.carregar(), Leitura { configuracoes, aviso: None });
        let pasta = arquivo.caminho.parent().unwrap();
        assert_eq!(fs::read_dir(pasta).unwrap().count(), 1);
    }

    #[test]
    fn arquivo_corrompido_e_guardado_e_o_usuario_avisado() {
        for conteudo in ["{ quebrado", r#"{"aparencia":{"tamanhoFonte":99}}"#, r#"{"versao":999}"#]
        {
            let (_pasta, arquivo) = cenario();
            gravar(&arquivo.caminho, conteudo);
            let leitura = arquivo.carregar();
            assert_eq!(leitura.configuracoes, Configuracoes::default());
            assert!(leitura.aviso.unwrap().contains("configuracoes.json.invalido"));
            assert_eq!(fs::read_to_string(copia_invalida(&arquivo)).unwrap(), conteudo);
        }
    }

    #[test]
    fn nao_apaga_o_que_outra_copia_do_programa_salvou() {
        let (_pasta, arquivo) = cenario();
        arquivo.carregar();
        arquivo.salvar(&Configuracoes::default()).unwrap();

        let outra = ArquivoConfiguracoes::na_pasta(arquivo.caminho.parent().unwrap().into());
        let mut configuracoes = outra.carregar().configuracoes;
        configuracoes.aparencia.tamanho_fonte = 18;
        outra.salvar(&configuracoes).unwrap();

        let erro = arquivo.salvar(&Configuracoes::default());
        assert!(matches!(erro, Err(ErroAplicacao::ConfiguracaoMudou)));
        assert_eq!(arquivo.carregar().configuracoes, configuracoes);
        arquivo.salvar(&Configuracoes::default()).unwrap();
    }

    #[test]
    fn arquivo_ilegivel_abre_com_o_padrao_avisa_e_nao_e_substituido() {
        let (_pasta, arquivo) = cenario();
        fs::create_dir_all(&arquivo.caminho).unwrap();
        let leitura = arquivo.carregar();
        assert_eq!(leitura.configuracoes, Configuracoes::default());
        assert!(leitura.aviso.unwrap().contains("não pôde ser lido"));
        let erro = arquivo.salvar(&Configuracoes::default());
        assert!(matches!(erro, Err(ErroAplicacao::SalvarConfiguracao(_))));
    }
}
