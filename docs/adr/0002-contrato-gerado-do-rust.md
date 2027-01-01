# ADR 0002: tipos do contrato gerados pelo Rust

**Data:** 2027-01-01 · **Situação:** aceita

## Contexto

A configuração e as mensagens trafegam entre Rust e TypeScript. Duas definições à mão divergem com o tempo.

## Decisão

O Rust é a fonte. O `cargo test` gera os tipos em `src/domain/contrato/` com o `ts-rs`. A esteira falha se o arquivo gerado estiver diferente do versionado.

## Consequências

Mudou um campo no Rust, rode `npm run teste:rust` e versione o resultado junto.
