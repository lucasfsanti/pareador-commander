# Protótipo: a ponte entre o telão e os pareadores

Prova de conceito da seção 2 de `docs/ESTUDO-TELAO.md`. Não é código do app: são páginas
mínimas que simulam a aba do organizador de dois pareadores, a ponte e o telão.

- `pareador.html`: a aba do organizador (dona do torneio; aplica os comandos que chegam).
- `ponte.html`: roda no endereço do pareador, escondida dentro do telão. Lê o `localStorage`,
  ouve o `BroadcastChannel`, só conversa com os endereços da lista e repassa os comandos para uma
  aba só gravar.
- `telao.html`: abre uma ponte por pareador (`?fontes=…`) e junta os torneios.
- `comum.js`: as peças que no app real ficam no `counter-libs` (módulo `telao`).

## Como rodar

```sh
node server.mjs &   # porta 8787
node teste.cjs      # Chromium com *.countergamehouse.com.br e *.outrosite.com.br → 127.0.0.1
```

O teste religa o particionamento de armazenamento do Chrome, que o Playwright desliga por
padrão. Sem isso, o caso 9 não prova nada.

## Resultado (2026-12-14, Chromium 158)

| # | Caso | Resultado |
|---|---|---|
| 1 | O telão recebe os torneios de dois pareadores em subdomínios diferentes | OK |
| 2 | Mudança na aba do organizador chega ao telão | OK (~5 ms) |
| 3 | Sem internet, as mudanças continuam chegando | OK |
| 4 | Resultado lançado no telão é aplicado pela aba do organizador e aparece no pareador | OK |
| 5 | Ação recusada pelas regras do pareador volta com a mensagem dele | OK |
| 6 | Com a aba do organizador fechada, a ponte aplica o comando; o pareador reaberto já mostra | OK |
| 7 | Telão recarregado recebe tudo de novo | OK |
| 8 | Um telão fora da lista de endereços não recebe os torneios | OK |
| 9 | Controle: um telão de **outro site** não enxerga o armazenamento do pareador (o Chrome separa) | OK: confirma que tudo precisa ficar em `countergamehouse.com.br` |

Falta conferir no Firefox (não há Firefox neste ambiente) e no endereço real, com HTTPS, depois
da troca de domínio.

Achado: `crypto.randomUUID()` só existe em página segura (HTTPS ou localhost). No site real é
HTTPS, mas o código da ponte não deve depender disso.
