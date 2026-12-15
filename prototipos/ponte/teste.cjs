// Testa a ponte no Chromium com os subdomínios apontados para esta máquina.
// Uso: node server.mjs & node teste.cjs
const { chromium } = require('playwright')
const P = process.env.PORT || 8787
const CMD = `http://commander.countergamehouse.com.br:${P}`
const PKM = `http://pokemon.countergamehouse.com.br:${P}`
const TELAO = `http://telao.countergamehouse.com.br:${P}`
const OUTRO = `http://telao.outrosite.com.br:${P}`
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FALHOU'} ${msg}`); if (!cond) process.exitCode = 1 }
const espera = (page, fn, arg, ms = 3000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false)

;(async () => {
  // O Playwright desliga o particionamento de armazenamento do Chrome; aqui ele volta a valer,
  // como no Chrome de verdade (a mesma lista do Playwright, sem ThirdPartyStoragePartitioning).
  const desligados = 'AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,BlockOriginHeaderModificationOnRedirect,Translate,AutoDeElevate,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion'
  const browser = await chromium.launch({
    ignoreDefaultArgs: [`--disable-features=${desligados}`],
    args: [
      `--disable-features=${desligados.replace('ThirdPartyStoragePartitioning,', '')}`,
      '--enable-features=ThirdPartyStoragePartitioning',
      `--host-resolver-rules=MAP *.countergamehouse.com.br 127.0.0.1, MAP *.outrosite.com.br 127.0.0.1`,
    ],
  })
  const ctx = await browser.newContext()
  const orgCmd = await ctx.newPage(); await orgCmd.goto(`${CMD}/pareador.html`)
  await orgCmd.evaluate(() => criar('cmd-1', 'Commander · Liga'))
  const orgPkm = await ctx.newPage(); await orgPkm.goto(`${PKM}/pareador.html`)
  await orgPkm.evaluate(() => criar('pkm-1', 'Pokémon · Sábado'))

  // 1. O telão junta os dois pareadores
  const tv = await ctx.newPage(); await tv.goto(`${TELAO}/telao.html?fontes=${CMD},${PKM}`)
  ok(await espera(tv, ([a, b]) => feeds[a]?.length === 1 && feeds[b]?.length === 1, [CMD, PKM]), '1. telão recebe os torneios dos dois pareadores (subdomínios diferentes)')

  // 2. Mudança na aba do organizador chega ao telão
  const t0 = Date.now()
  await orgCmd.evaluate(() => mudarRodada('cmd-1'))
  ok(await espera(tv, (o) => feeds[o][0].stage.label === 'Rodada 2', CMD), `2. mudança na aba do organizador chega ao telão (${Date.now() - t0} ms)`)

  // 3. Sem internet, continua
  await ctx.setOffline(true)
  await orgPkm.evaluate(() => mudarRodada('pkm-1'))
  ok(await espera(tv, (o) => feeds[o][0].stage.label === 'Rodada 2', PKM), '3. sem internet, as mudanças continuam chegando')

  // 4. Comando do telão aplicado pela aba do organizador
  await tv.evaluate((o) => comando(o, { eventId: 'cmd-1', type: 'result', matchId: '1', value: 'Ana' }), CMD)
  ok(await espera(tv, () => respostas.some(r => r.resposta.ok && r.quem === 'aba do organizador')), '4. resultado lançado no telão é aplicado pela aba do organizador')
  ok(await orgCmd.evaluate(() => JSON.parse(localStorage.getItem('prototipo:torneios'))[0].resultados['1'] === 'Ana'), '   e aparece no pareador')

  // 5. Regra do pareador recusa e a mensagem volta
  await tv.evaluate((o) => comando(o, { eventId: 'cmd-1', type: 'action', id: 'pair-next' }), CMD)
  ok(await espera(tv, () => respostas.some(r => !r.resposta.ok && r.resposta.message === 'Faltam 1 resultados')), '5. ação recusada pelas regras do pareador volta com a mensagem dele')

  // 6. Aba do organizador fechada: a ponte aplica sozinha
  await orgCmd.close()
  await tv.evaluate((o) => comando(o, { eventId: 'cmd-1', type: 'result', matchId: '2', value: 'Bruno' }), CMD)
  ok(await espera(tv, () => respostas.some(r => r.resposta.ok && r.quem === 'ponte')), '6. com a aba do organizador fechada, a ponte aplica o comando')
  await ctx.setOffline(false)
  const orgCmd2 = await ctx.newPage(); await orgCmd2.goto(`${CMD}/pareador.html`)
  ok(await orgCmd2.evaluate(() => JSON.parse(localStorage.getItem('prototipo:torneios'))[0].resultados['2'] === 'Bruno'), '   e o pareador reaberto já mostra o resultado')

  // 7. Telão recarregado volta com tudo
  await tv.reload()
  ok(await espera(tv, ([a, b]) => feeds[a]?.length === 1 && feeds[b]?.length === 1, [CMD, PKM]), '7. telão recarregado recebe tudo de novo')

  // 8. Segurança: telão de outro endereço não recebe nada
  const intruso = await ctx.newPage(); await intruso.goto(`${OUTRO}/telao.html?fontes=${CMD}`)
  await intruso.waitForTimeout(800)
  ok(await intruso.evaluate(() => Object.keys(feeds).length === 0), '8. um telão fora da lista não recebe os torneios')

  // 9. Controle: o navegador separa o armazenamento quando o site é outro
  const d1 = await ctx.newPage(); await d1.goto(`${TELAO}/telao.html?fontes=${CMD}&diagnostico`)
  const d2 = await ctx.newPage(); await d2.goto(`${OUTRO}/telao.html?fontes=${CMD}&diagnostico`)
  await espera(d1, () => diagnosticos.length > 0); await espera(d2, () => diagnosticos.length > 0)
  const v1 = await d1.evaluate(() => diagnosticos[0].torneios); const v2 = await d2.evaluate(() => diagnosticos[0].torneios)
  ok(v1 === 1 && v2 === 0, `9. mesmo site enxerga o armazenamento do pareador (${v1} torneio); outro site não (${v2}): a ponte depende de ficar tudo em countergamehouse.com.br`)

  console.log(`Chromium ${browser.version()}`)
  await browser.close()
})()
