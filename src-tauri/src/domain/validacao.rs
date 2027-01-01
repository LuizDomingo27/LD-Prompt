//! Verificações reaproveitadas pelos campos da configuração.

use std::ops::RangeInclusive;

use super::erros::ErroValidacao;

/// Recusa texto vazio, longo demais ou com caractere de controle.
pub fn texto_curto(campo: &str, valor: &str, maximo: usize) -> Result<(), ErroValidacao> {
    if valor.trim().is_empty() {
        return Err(ErroValidacao::novo(campo, "Preencha este campo."));
    }
    if valor.chars().count() > maximo {
        let mensagem = format!("Use no máximo {maximo} caracteres.");
        return Err(ErroValidacao::novo(campo, mensagem));
    }
    if valor.chars().any(char::is_control) {
        return Err(ErroValidacao::novo(campo, "Há um caractere não permitido."));
    }
    Ok(())
}

/// Recusa número fora da faixa.
pub fn faixa<T: PartialOrd + std::fmt::Display>(
    campo: &str,
    valor: &T,
    limites: &RangeInclusive<T>,
) -> Result<(), ErroValidacao> {
    if limites.contains(valor) {
        return Ok(());
    }
    let mensagem = format!("Use um valor de {} a {}.", limites.start(), limites.end());
    Err(ErroValidacao::novo(campo, mensagem))
}
