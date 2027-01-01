//! Freio entre o shell e a tela: se a tela não dá conta, o aplicativo para de ler e o próprio
//! sistema segura o programa. Sem isso, um `yes` encheria a memória.

use std::sync::{Condvar, Mutex, PoisonError};

use crate::shared::travar;

/// Bytes enviados e ainda não desenhados que pausam a leitura.
pub const LIMITE_PAUSA: usize = 256 * 1024;
/// Bytes pendentes que retomam a leitura. Precisa ser maior que o lote de confirmação da tela.
pub const LIMITE_RETOMADA: usize = 64 * 1024;

#[derive(Debug, Default)]
struct Estado {
    pendentes: usize,
    pausado: bool,
    cancelado: bool,
}

/// O que fazer com o próximo trecho lido.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Vaga {
    Enviar,
    /// A sessão acabou: continue lendo para o sistema liberar o terminal, mas não envie.
    Descartar,
}

#[derive(Debug, Default)]
pub struct ControleFluxo {
    estado: Mutex<Estado>,
    liberado: Condvar,
}

impl ControleFluxo {
    /// Espera até haver vaga para enviar.
    pub fn aguardar_vaga(&self) -> Vaga {
        let estado = self
            .liberado
            .wait_while(travar(&self.estado), |estado| estado.pausado && !estado.cancelado)
            .unwrap_or_else(PoisonError::into_inner);
        if estado.cancelado { Vaga::Descartar } else { Vaga::Enviar }
    }

    pub fn registrar_envio(&self, bytes: usize) {
        let mut estado = travar(&self.estado);
        estado.pendentes = estado.pendentes.saturating_add(bytes);
        estado.pausado = estado.pausado || estado.pendentes >= LIMITE_PAUSA;
    }

    /// A tela desenhou esta quantidade de bytes.
    pub fn confirmar(&self, bytes: usize) {
        let mut estado = travar(&self.estado);
        estado.pendentes = estado.pendentes.saturating_sub(bytes);
        if estado.pausado && estado.pendentes <= LIMITE_RETOMADA {
            estado.pausado = false;
            self.liberado.notify_all();
        }
    }

    /// Libera quem estiver esperando e descarta o que vier depois.
    pub fn cancelar(&self) {
        travar(&self.estado).cancelado = true;
        self.liberado.notify_all();
    }
}

#[cfg(test)]
mod testes {
    use std::sync::{Arc, mpsc};
    use std::thread;
    use std::time::Duration;

    use super::*;

    const ESPERA_CURTA: Duration = Duration::from_millis(50);
    const ESPERA_MAXIMA: Duration = Duration::from_secs(5);

    fn esperar_em_outra_thread(controle: &Arc<ControleFluxo>) -> mpsc::Receiver<Vaga> {
        let (envio, recepcao) = mpsc::channel();
        let controle = Arc::clone(controle);
        thread::spawn(move || envio.send(controle.aguardar_vaga()));
        recepcao
    }

    #[test]
    fn libera_enquanto_a_tela_acompanha() {
        let controle = ControleFluxo::default();
        controle.registrar_envio(LIMITE_PAUSA - 1);
        assert_eq!(controle.aguardar_vaga(), Vaga::Enviar);
    }

    #[test]
    fn pausa_no_limite_e_so_retoma_quando_a_tela_alcanca() {
        let controle = Arc::new(ControleFluxo::default());
        controle.registrar_envio(LIMITE_PAUSA);
        let vaga = esperar_em_outra_thread(&controle);
        assert!(vaga.recv_timeout(ESPERA_CURTA).is_err());

        controle.confirmar(LIMITE_PAUSA - LIMITE_RETOMADA - 1);
        assert!(vaga.recv_timeout(ESPERA_CURTA).is_err());

        controle.confirmar(1);
        assert_eq!(vaga.recv_timeout(ESPERA_MAXIMA), Ok(Vaga::Enviar));
    }

    #[test]
    fn cancelar_solta_quem_espera_e_manda_descartar() {
        let controle = Arc::new(ControleFluxo::default());
        controle.registrar_envio(LIMITE_PAUSA);
        let vaga = esperar_em_outra_thread(&controle);
        controle.cancelar();
        assert_eq!(vaga.recv_timeout(ESPERA_MAXIMA), Ok(Vaga::Descartar));
    }

    #[test]
    fn confirmacao_maior_que_o_enviado_nao_estoura() {
        let controle = ControleFluxo::default();
        controle.registrar_envio(10);
        controle.confirmar(usize::MAX);
        assert_eq!(controle.aguardar_vaga(), Vaga::Enviar);
    }
}
