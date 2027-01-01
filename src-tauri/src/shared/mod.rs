//! Utilitário usado por mais de uma camada.

use std::sync::{Mutex, MutexGuard, PoisonError};

/// Trava o mutex mesmo que outra thread tenha entrado em pânico com ele. Os dados protegidos aqui
/// são trocados por inteiro, então nunca ficam pela metade.
pub fn travar<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
