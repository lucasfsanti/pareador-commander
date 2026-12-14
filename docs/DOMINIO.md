# Domínio próprio (commander.countergamehouse.com.br)

O site é publicado pelo GitHub Pages (workflow `.github/workflows/deploy.yml`) na raiz de
`https://commander.countergamehouse.com.br/`. Antes ele ficava em `https://lucasfsanti.github.io/pareador-commander/`.

## Como o build escolhe o caminho

O workflow gera o site para a raiz (`/`). A variável do repositório `PAGES_BASE_URL` (Settings → Secrets and
variables → Actions → Variables), se existir, troca esse caminho: com `/pareador-commander/`, o site volta a
funcionar em `lucasfsanti.github.io/pareador-commander/`.

O código do app não tem endereço fixo: links de evento, telão, página de conta e modelos de reconhecimento
de rosto usam `app.baseURL` e `window.location.origin`. Não há arquivo `CNAME` no repositório: com deploy
por GitHub Actions o GitHub ignora esse arquivo, e o domínio fica só em Settings → Pages. O app não tem
manifest de PWA.

## DNS

O DNS de `countergamehouse.com.br` está na **Cloudflare** (servidores `*.ns.cloudflare.com`); o domínio é
registrado na LocaWeb, mas a zona da LocaWeb não vale enquanto os servidores forem os da Cloudflare. O
domínio principal aponta para a loja e não muda.

| Type | Name | Target | Proxy status |
| --- | --- | --- | --- |
| CNAME | `commander` | `lucasfsanti.github.io` | DNS only (nuvem cinza) |
| CNAME | `timer` | `lucasfsanti.github.io` | DNS only (nuvem cinza) |

Sem registro curinga (`*`). A verificação do domínio no GitHub (TXT `_github-pages-challenge-<conta>`) é
opcional e não foi feita: verificar na conta pessoal impediria outras contas do GitHub de publicar em
subdomínios da Counter. Se um dia for feita, que seja numa organização do GitHub da Counter.

## Ordem da troca

1. **Antes**, sem efeito no site:
   - Criar os CNAME acima e conferir que respondem
     (`https://dns.google/resolve?name=commander.countergamehouse.com.br&type=CNAME`).
   - No Supabase, em Authentication → URL Configuration → Redirect URLs, acrescentar
     `https://commander.countergamehouse.com.br/**` (mantendo os endereços atuais).
   - Organizadores: torneio que só existe no navegador (não sincronizado) precisa de **Exportar backup
     (JSON)** no endereço antigo. O `localStorage` é por endereço: depois da troca o endereço antigo
     redireciona e os dados locais dele deixam de ser abertos.
2. **A troca** (alguns minutos fora do ar; faça sem evento acontecendo):
   1. Settings → Pages → Custom domain: `commander.countergamehouse.com.br` → Save.
   2. Logo em seguida, merge do PR que muda o caminho para a raiz. O push na `main` publica sozinho; até o
      workflow terminar o site fica em branco, porque o GitHub já redireciona e o build antigo ainda espera
      `/pareador-commander/`.
3. **Depois**:
   - Quando o certificado sair (minutos, até 24 h), marcar **Enforce HTTPS** em Settings → Pages.
   - Supabase: **Site URL** = `https://commander.countergamehouse.com.br/`.
   - Organizadores entram de novo no endereço novo; torneios sincronizados aparecem em Eventos, os outros
     voltam por **Restaurar backup**.

## Links antigos

Com o domínio configurado, o GitHub redireciona `lucasfsanti.github.io/pareador-commander/<caminho>` para
`commander.countergamehouse.com.br/<caminho>`. Links e QR codes de eventos já divulgados continuam
funcionando enquanto o domínio estiver configurado.

## Voltar atrás

Remover o domínio em Settings → Pages, criar a variável `PAGES_BASE_URL` = `/pareador-commander/` e rodar o
workflow de novo (Actions → "Testar e publicar no GitHub Pages" → Run workflow).

## Counter-Time-Walk (timer.countergamehouse.com.br)

O timer standalone muda do mesmo jeito, no repositório Counter-Time-Walk: o workflow dele gera para a raiz, e
`PAGES_BASE_URL` = `/Counter-Time-Walk/` volta ao endereço antigo. Troca: Custom domain
`timer.countergamehouse.com.br`, merge do PR na `master`, e depois Enforce HTTPS.

Dentro do pareador o timer vem no build (layer) e não depende do endereço do Time Walk: as duas trocas são
independentes. Não configure domínio no repositório `lucasfsanti.github.io` (site de usuário): isso moveria
todos os sites do usuário.
