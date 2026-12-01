/**
 * Script para rodar no console do navegador, numa aba logada do EventLink
 * (https://eventlink.wizards.com/.../events/<id>). Ele usa a sessão do
 * próprio organizador para ler a lista de inscritos via a API GraphQL
 * interna do EventLink e copia um JSON para colar no Pareador Commander.
 *
 * EXPERIMENTAL: a API não é pública nem documentada pela Wizards (o
 * endpoint e o cookie foram identificados a partir do projeto open source
 * Scrap Trawler, MIT). Pode parar de funcionar sem aviso. Ver docs/EVENTLINK.md.
 */
export const EVENTLINK_GRAPHQL_ENDPOINT = 'https://api.tabletop.wizards.com/silverbeak-griffin-service/graphql'

const SCRIPT = String.raw`(async () => {
  const ENDPOINT = '${EVENTLINK_GRAPHQL_ENDPOINT}';
  const fromUrl = location.pathname.match(/events\/(\d+)/);
  const eventId = fromUrl ? fromUrl[1] : prompt('ID do evento no EventLink (número na URL do evento):');
  if (!eventId) return;
  const cookie = document.cookie.split('; ').find(c => c.startsWith('clientAuth='));
  if (!cookie) { alert('Sessão do EventLink não encontrada (cookie clientAuth). Rode o script numa aba logada em eventlink.wizards.com.'); return; }
  let token;
  try { token = JSON.parse(atob(decodeURIComponent(cookie.slice(11)))).access_token; } catch (e) { alert('Não foi possível ler o token da sessão do EventLink.'); return; }
  const version = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'x-wotc-client': 'client:eventlink version:' + version + ' platform:' + (navigator.platform || 'unknown') };
  const player = 'personaId displayName firstName lastName status';
  const attempts = [
    { emails: true, q: 'query($id: ID!) { event(id: $id) { id title registeredPlayers { ' + player + ' emailAddress } interestedPlayers { personaId emailAddress } } }' },
    { emails: true, q: 'query($id: ID!) { event(id: $id) { id title registeredPlayers { ' + player + ' } interestedPlayers { personaId emailAddress } } }' },
    { emails: false, q: 'query($id: ID!) { event(id: $id) { id title registeredPlayers { ' + player + ' } } }' },
  ];
  let event = null, lastError = null;
  for (const attempt of attempts) {
    const res = await fetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify({ query: attempt.q, variables: { id: eventId } }) }).then(r => r.json()).catch(e => ({ errors: [e] }));
    if (!res.errors && res.data && res.data.event) { event = res.data.event; break; }
    lastError = res.errors;
  }
  if (!event) { console.error('[Pareador Commander] Falha ao consultar o EventLink:', lastError); alert('Falha ao consultar o EventLink — detalhes no console.'); return; }
  const interested = new Map((event.interestedPlayers || []).filter(p => p.emailAddress).map(p => [p.personaId, p.emailAddress]));
  const players = (event.registeredPlayers || []).map(p => Object.assign({}, p, { emailAddress: p.emailAddress || interested.get(p.personaId) || null }));
  const out = { source: 'eventlink', eventId: String(event.id), title: event.title, emailsAvailable: players.some(p => p.emailAddress), players };
  const text = JSON.stringify(out);
  const summary = players.length + ' inscritos (' + players.filter(p => p.emailAddress).length + ' com e-mail).';
  try { await navigator.clipboard.writeText(text); alert('Copiado! ' + summary + ' Cole na tela de importação do Pareador Commander.'); }
  catch (e) { if (typeof copy === 'function') { copy(text); alert('Copiado! ' + summary); } else { console.log(text); alert(summary + ' Copie o JSON impresso no console.'); } }
})();`

export function eventLinkConsoleScript(): string {
  return SCRIPT
}
