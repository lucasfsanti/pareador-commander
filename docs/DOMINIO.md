# Domínio próprio (commander.countergamehouse.com.br)

O site é publicado pelo GitHub Pages (workflow `.github/workflows/deploy.yml`). Sem configuração, ele fica
em `https://lucasfsanti.github.io/pareador-commander/`. Para responder em
`https://commander.countergamehouse.com.br/`, o app passa a ser gerado na raiz (`/`).

## Como o build escolhe o caminho

O workflow lê a variável do repositório `PAGES_BASE_URL` (Settings → Secrets and variables → Actions →
Variables):

| `PAGES_BASE_URL` | Caminho do build | Endereço |
| --- | --- | --- |
| (não existe) | `/pareador-commander/` | `lucasfsanti.github.io/pareador-commander/` |
| `/` | `/` | `commander.countergamehouse.com.br/` |

O código do app não tem endereço fixo: links de evento, telão, página de conta e modelos de reconhecimento
de rosto usam `app.baseURL` e `window.location.origin`. Não há arquivo `CNAME` no repositório: com deploy
por GitHub Actions o GitHub ignora esse arquivo, e o domínio fica só em Settings → Pages. O app não tem
manifest de PWA.

## Ordem da troca

O DNS de `countergamehouse.com.br` está na **Cloudflare** (servidores `*.ns.cloudflare.com`); o domínio é
registrado na LocaWeb, mas a zona da LocaWeb não vale enquanto os servidores forem os da Cloudflare.

1. **Antes**, sem efeito no site:
   - Verificar o domínio no GitHub (foto → Settings → Pages → Add a domain → `countergamehouse.com.br`) e
     criar na Cloudflare o registro TXT que ele pede (`_github-pages-challenge-lucasfsanti`). Mantenha o TXT.
   - Na Cloudflare, criar `CNAME commander → lucasfsanti.github.io`, com **Proxy status: DNS only** (nuvem
     cinza). Sem o nome do repositório e sem curinga (`*`).
   - No Supabase, em Authentication → URL Configuration → Redirect URLs, acrescentar
     `https://commander.countergamehouse.com.br/**` (mantendo os endereços atuais).
   - Organizadores: torneio que só existe no navegador (não sincronizado) precisa de **Exportar backup
     (JSON)** no endereço antigo. O `localStorage` é por endereço: depois da troca o endereço antigo
     redireciona e os dados locais dele deixam de ser abertos.
2. **A troca** (alguns minutos fora do ar; faça sem evento acontecendo):
   1. Criar a variável `PAGES_BASE_URL` com valor `/`.
   2. Settings → Pages → Custom domain: `commander.countergamehouse.com.br` → Save.
   3. Actions → "Testar e publicar no GitHub Pages" → Run workflow (main). Entre os passos 2 e o fim do
      workflow o site fica em branco: o GitHub já redireciona, mas o build antigo ainda espera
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

Remover o domínio em Settings → Pages, apagar a variável `PAGES_BASE_URL` e rodar o workflow de novo.

## Counter-Time-Walk (timer.countergamehouse.com.br)

O timer standalone muda do mesmo jeito, no repositório Counter-Time-Walk: o workflow dele lê a mesma variável
`PAGES_BASE_URL` (sem ela, `/Counter-Time-Walk/`). DNS: `CNAME timer → lucasfsanti.github.io`, DNS only (a
verificação do domínio já cobre o subdomínio). Troca: variável `/`, Custom domain
`timer.countergamehouse.com.br`, rodar "Deploy to GitHub Pages" na `master`, e depois Enforce HTTPS.

Dentro do pareador o timer vem no build (layer) e não depende do endereço do Time Walk: as duas trocas são
independentes. Não configure domínio no repositório `lucasfsanti.github.io` (site de usuário): isso moveria
todos os sites do usuário.
