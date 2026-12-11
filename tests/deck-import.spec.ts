import { describe, expect, it } from 'vitest'
import { archidektSource, archidektToArena, type ArchidektDeck } from '../supabase/functions/_shared/archidekt'
import {
  CACHE_MAX_AGE_MS, arenaLine, handleImportRequest, importDeck, importableLink, parseDeckLink,
  type CachedDeck, type DeckCache, type ImportDeps,
} from '../supabase/functions/_shared/importar-deck'
import { moxfieldSource, moxfieldToArena, type MoxfieldDeck } from '../supabase/functions/_shared/moxfield'
import { supabaseCache, supabaseThrottle } from '../supabase/functions/_shared/supabase-store'
import { parseArenaDecklist } from '../app/domain/decklist'
import realDeck from './fixtures/archidekt-deck.json'

/** Deck real do Archidekt (só os campos usados), com 1 comandante e 100 cartas. */
const archidekt = realDeck as ArchidektDeck

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Quadro do Moxfield como a API v3 devolve: as cartas num objeto, pela chave da carta no deck. */
function board(cards: [quantity: number, name: string, set?: string, cn?: string][]) {
  return {
    count: cards.reduce((n, [q]) => n + q, 0),
    cards: Object.fromEntries(cards.map(([quantity, name, set, cn], i) => [`k${i}`, { quantity, boardType: 'x', card: { name, set, cn } }])),
  }
}

/**
 * Deck do Moxfield no formato da API v3 (`/v3/decks/all/:id`), montado à mão a
 * partir do esquema do pacote `moxfield-api`: o Moxfield não deixa buscar um
 * deck real daqui sem o user-agent. Comandantes com partner, companion,
 * sideboard, maybeboard e tokens.
 */
const moxfield: MoxfieldDeck = {
  name: ' Tymna Thrasios ',
  boards: {
    commanders: board([[1, 'Thrasios, Triton Hero', 'c16', '46'], [1, 'Tymna the Weaver', 'c16', '48']]),
    companions: board([[1, 'Lurrus of the Dream-Den', 'iko', '226']]),
    mainboard: board([
      [1, 'Sol Ring', 'c21', '263'],
      [1, 'Arcane Signet', 'eld', '331'],
      [1, 'Agadeem\'s Awakening // Agadeem, the Undercrypt', 'znr', '90'],
      [1, 'Lista sem edição'],
      [1, 'Edição estranha', 'plst-x', '1'],
      [93, 'Island', 'und', '89'],
    ]),
    sideboard: board([[1, 'Reserva', 'abc', '1']]),
    maybeboard: board([[1, 'Talvez', 'abc', '2']]),
    tokens: board([[1, 'Treasure', 'tc16', '1']]),
  },
}

/** Cache em memória, com a contagem de leituras e gravações. */
function memoryCache(initial: Record<string, CachedDeck> = {}) {
  const store = new Map(Object.entries(initial))
  const calls = { get: 0, put: 0 }
  const cache: DeckCache = {
    async get(platform, id) {
      calls.get++
      return store.get(`${platform}:${id}`) ?? null
    },
    async put(platform, id, deck) {
      calls.put++
      store.set(`${platform}:${id}`, deck)
    },
  }
  return { cache, store, calls }
}

const NOW = new Date('2026-12-11T12:00:00Z')

/** Moxfield ligado (com user-agent), com fetch e limite de pedidos contados. */
function moxfieldDeps(over: Partial<ImportDeps> = {}) {
  const requests: { url: string; headers: Headers }[] = []
  let turns = 0
  const deps: ImportDeps = {
    fetch: async (url, init) => {
      requests.push({ url: String(url), headers: new Headers(init?.headers) })
      return jsonResponse(200, moxfield)
    },
    throttle: async () => {
      turns++
      return true
    },
    now: () => NOW,
    ...over,
  }
  return { deps, requests, turns: () => turns }
}

describe('parseDeckLink', () => {
  it('reconhece o Archidekt com ou sem https, www, nome do deck e pela API', () => {
    for (const link of [
      'https://archidekt.com/decks/7031486/buffs_by_hans',
      'archidekt.com/decks/7031486',
      'https://www.archidekt.com/decks/7031486#maybeboard',
      'https://archidekt.com/api/decks/7031486/',
      '  https://archidekt.com/decks/7031486?tab=stats  ',
    ]) expect(parseDeckLink(link)).toEqual({ platform: 'archidekt', id: '7031486', url: 'https://archidekt.com/decks/7031486' })
  })

  it('reconhece o Moxfield e normaliza o link do deck', () => {
    expect(parseDeckLink('https://moxfield.com/decks/AbC-12_x')).toEqual({ platform: 'moxfield', id: 'AbC-12_x', url: 'https://moxfield.com/decks/AbC-12_x' })
    expect(parseDeckLink('www.moxfield.com/decks/AbC12/primer?x=1')).toEqual({ platform: 'moxfield', id: 'AbC12', url: 'https://moxfield.com/decks/AbC12' })
    // Link do Moxfield que não é de um deck: reconhecido, mas sem id (não importa).
    expect(parseDeckLink('https://moxfield.com/users/fulano')).toMatchObject({ platform: 'moxfield', id: '' })
  })

  it('reconhece a LigaMagic (que não é importada)', () => {
    expect(parseDeckLink('https://www.ligamagic.com.br/?view=dks/deck&id=1234567')).toMatchObject({ platform: 'ligamagic', id: '1234567' })
    expect(parseDeckLink('ligamagic.com.br/?view=dks/deck&id=1')).toMatchObject({ platform: 'ligamagic' })
  })

  it('recusa texto que não é link de deck', () => {
    for (const text of ['', 'Sol Ring', '1 Sol Ring (C21) 263', 'https://scryfall.com/card/c21/263', 'https://archidekt.com/search/decks', 'archidekt.com/decks/abc', `https://moxfield.com/decks/${'a'.repeat(600)}`])
      expect(parseDeckLink(text)).toBeNull()
  })

  it('só Moxfield e Archidekt com o id do deck são importáveis', () => {
    expect(importableLink(parseDeckLink('moxfield.com/decks/abc'))).toBe(true)
    expect(importableLink(parseDeckLink('archidekt.com/decks/1'))).toBe(true)
    expect(importableLink(parseDeckLink('moxfield.com/users/x'))).toBe(false)
    expect(importableLink(parseDeckLink('ligamagic.com.br/?view=dks/deck&id=1'))).toBe(false)
    expect(importableLink(null)).toBe(false)
  })
})

describe('arenaLine', () => {
  it('põe a edição em maiúsculas e só quando o leitor da lista a reconhece', () => {
    expect(arenaLine(1, 'Sol Ring', 'c21', '263')).toBe('1 Sol Ring (C21) 263')
    expect(arenaLine(2, ' Island ', null, null)).toBe('2 Island')
    expect(arenaLine(1, 'X', 'plst-x', '1')).toBe('1 X')
    expect(arenaLine(1, 'X', 'abc', '1 a')).toBe('1 X')
  })
})

describe('archidektToArena', () => {
  it('converte um deck real em lista válida, com nome, comandante e edição de cada carta', () => {
    const { name, decklist } = archidektToArena(archidekt)
    expect(name).toBe('Buffs by Hans')
    expect(decklist).toMatch(/^About\nName Buffs by Hans\n\nCommander\n1 Xyris, the Writhing Storm \(\w+\) \S+\n\nDeck\n/)
    expect(decklist).toContain('1 Thrash // Threat (RNA)')

    const parsed = parseArenaDecklist(decklist)
    expect(parsed.name).toBe('Buffs by Hans')
    expect(parsed.commanders).toEqual(['Xyris, the Writhing Storm'])
    expect(parsed.mainCount).toBe(100)
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([])
  })

  it('deixa de fora maybeboard, sideboard e cartas apagadas; companion na seção própria', () => {
    const card = (name: string, extra: Partial<ArchidektDeck['cards'][number]> = {}) => ({
      quantity: 1, categories: ['Ramp'], card: { collectorNumber: '1', edition: { editioncode: 'abc' }, oracleCard: { name } }, ...extra,
    })
    const deck: ArchidektDeck = {
      name: 'Teste',
      categories: [
        { name: 'Commander', isPremier: true, includedInDeck: true },
        { name: 'Ramp', isPremier: false, includedInDeck: true },
        { name: 'Maybeboard', isPremier: false, includedInDeck: false },
        { name: 'Sideboard', isPremier: false, includedInDeck: false },
      ],
      cards: [
        card('Kinnan, Bonder Prodigy', { categories: ['Commander'] }),
        card('Lurrus of the Dream-Den', { categories: ['Sideboard'], companion: true }),
        card('Sol Ring'),
        card('Talvez', { categories: ['Maybeboard'] }),
        card('Reserva', { categories: ['Sideboard', 'Ramp'] }),
        card('Apagada', { deletedAt: '2024-01-01T00:00:00Z' }),
        card('Sem categoria', { categories: [] }),
        card('Sem edição', { card: { collectorNumber: null, edition: null, oracleCard: { name: 'Sem edição' } } }),
        { quantity: 30, categories: ['Land'], card: { collectorNumber: '89', edition: { editioncode: 'und' }, oracleCard: { name: 'Island' } } },
      ],
    }
    expect(archidektToArena(deck).decklist).toBe([
      'About', 'Name Teste', '',
      'Commander', '1 Kinnan, Bonder Prodigy (ABC) 1', '',
      'Companion', '1 Lurrus of the Dream-Den (ABC) 1', '',
      'Deck', '1 Sol Ring (ABC) 1', '1 Sem categoria (ABC) 1', '1 Sem edição', '30 Island (UND) 89',
    ].join('\n'))
  })
})

describe('moxfieldToArena', () => {
  it('converte comandantes, companion e deck principal (em ordem alfabética), sem sideboard, maybeboard e tokens', () => {
    const { name, decklist } = moxfieldToArena(moxfield)
    expect(name).toBe('Tymna Thrasios')
    expect(decklist).toBe([
      'About', 'Name Tymna Thrasios', '',
      'Commander', '1 Thrasios, Triton Hero (C16) 46', '1 Tymna the Weaver (C16) 48', '',
      'Companion', '1 Lurrus of the Dream-Den (IKO) 226', '',
      'Deck',
      '1 Agadeem\'s Awakening // Agadeem, the Undercrypt (ZNR) 90',
      '1 Arcane Signet (ELD) 331',
      '1 Edição estranha',
      '93 Island (UND) 89',
      '1 Lista sem edição',
      '1 Sol Ring (C21) 263',
    ].join('\n'))

    const parsed = parseArenaDecklist(decklist)
    expect(parsed.commanders).toEqual(['Thrasios, Triton Hero', 'Tymna the Weaver'])
    expect(parsed.mainCount).toBe(100)
    expect(parsed.companionCount).toBe(1)
    expect(parsed.errors).toEqual([])
  })

  it('aceita deck sem nome, sem comandante e com quadros vazios', () => {
    expect(moxfieldToArena({ boards: { mainboard: board([[1, 'Sol Ring']]), commanders: { count: 0, cards: {} } } }).decklist).toBe('Deck\n1 Sol Ring')
  })
})

describe('importDeck: Moxfield', () => {
  const source = moxfieldSource('ua-secreto')
  const link = 'https://moxfield.com/decks/AbC-12_x'

  it('busca pela API v3 com o user-agent, esperando a vez no limite, e guarda no cache', async () => {
    const { cache, store } = memoryCache()
    const { deps, requests, turns } = moxfieldDeps({ cache })
    const res = await importDeck({ url: link }, source, deps)

    expect(requests.map(r => r.url)).toEqual(['https://api2.moxfield.com/v3/decks/all/AbC-12_x'])
    expect(requests[0]!.headers.get('user-agent')).toBe('ua-secreto')
    expect(turns()).toBe(1)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ platform: 'moxfield', name: 'Tymna Thrasios', fetchedAt: NOW.toISOString(), cached: false })
    expect(res.body.decklist).toBe(moxfieldToArena(moxfield).decklist)
    expect(store.get('moxfield:AbC-12_x')).toEqual({ name: 'Tymna Thrasios', decklist: res.body.decklist, fetchedAt: NOW.toISOString() })
  })

  it('devolve do cache a lista buscada há menos de 5 minutos, sem buscar nem gastar a vez', async () => {
    const fetchedAt = new Date(NOW.getTime() - CACHE_MAX_AGE_MS + 1000).toISOString()
    const { cache } = memoryCache({ 'moxfield:AbC-12_x': { name: 'Guardado', decklist: 'Deck\n1 Sol Ring', fetchedAt } })
    const { deps, requests, turns } = moxfieldDeps({ cache })
    const res = await importDeck({ url: 'moxfield.com/decks/AbC-12_x/primer' }, source, deps)

    expect(requests).toEqual([])
    expect(turns()).toBe(0)
    expect(res).toEqual({ status: 200, body: { platform: 'moxfield', name: 'Guardado', decklist: 'Deck\n1 Sol Ring', fetchedAt, cached: true } })
  })

  it('busca de novo com o cache vencido ou com "Buscar de novo" (refresh)', async () => {
    const old = new Date(NOW.getTime() - CACHE_MAX_AGE_MS).toISOString()
    const fresh = NOW.toISOString()
    for (const [fetchedAt, refresh] of [[old, undefined], [fresh, true]] as const) {
      const { cache, calls } = memoryCache({ 'moxfield:AbC-12_x': { name: 'Guardado', decklist: 'Deck\n1 Sol Ring', fetchedAt } })
      const { deps, requests } = moxfieldDeps({ cache })
      const res = await importDeck({ url: link, refresh }, source, deps)
      expect(requests).toHaveLength(1)
      expect(res.body).toMatchObject({ name: 'Tymna Thrasios', cached: false })
      expect(calls.put).toBe(1)
    }
  })

  it('só aceita links de deck do Moxfield', async () => {
    for (const url of ['https://archidekt.com/decks/1', 'https://moxfield.com/users/fulano', 'https://www.ligamagic.com.br/?view=dks/deck&id=1', 'https://example.com/decks/abc', 'Sol Ring', undefined, 42]) {
      const { deps, requests, turns } = moxfieldDeps()
      const res = await importDeck({ url }, source, deps)
      expect(res.status).toBe(400)
      expect(res.body.error).toContain('deck do Moxfield')
      expect(requests).toEqual([])
      expect(turns()).toBe(0)
    }
  })

  it('sem o user-agent configurado, explica como exportar, sem buscar', async () => {
    const { deps, requests, turns } = moxfieldDeps()
    for (const ua of [undefined, '', '  ']) {
      const res = await importDeck({ url: link }, moxfieldSource(ua), deps)
      expect(res.status).toBe(503)
      expect(res.body.error).toMatch(/^A importação do Moxfield ainda não está ativa\. No Moxfield, abra o deck, clique em Export → MTG Arena/)
    }
    expect(requests).toEqual([])
    expect(turns()).toBe(0)
  })

  it('com a fila cheia, pede para tentar de novo, sem buscar', async () => {
    const { deps, requests } = moxfieldDeps({ throttle: async () => false })
    const res = await importDeck({ url: link }, source, deps)
    expect(res.status).toBe(429)
    expect(res.body.error).toContain('Muitas importações do Moxfield')
    expect(requests).toEqual([])
  })

  it('se não der para reservar a vez, não busca (nunca passa do limite)', async () => {
    const logs: string[] = []
    const { deps, requests } = moxfieldDeps({ throttle: async () => { throw new Error('banco fora do ar') }, log: m => logs.push(m) })
    const res = await importDeck({ url: link }, source, deps)
    expect(res.status).toBe(503)
    expect(requests).toEqual([])
    expect(logs).toEqual(['limite de pedidos: banco fora do ar'])
  })

  it('cache com problema não impede a importação', async () => {
    const logs: string[] = []
    const broken: DeckCache = {
      get: async () => { throw new Error('sem banco') },
      put: async () => { throw new Error('sem banco') },
    }
    const { deps } = moxfieldDeps({ cache: broken, log: m => logs.push(m) })
    const res = await importDeck({ url: link }, source, deps)
    expect(res.status).toBe(200)
    expect(logs).toEqual(['cache (leitura): sem banco', 'cache (gravação): sem banco'])
  })

  it('responde com erro em português e não guarda erros no cache', async () => {
    const cases: [Response | Error, number, string][] = [
      [jsonResponse(404, {}), 404, 'privado'],
      [jsonResponse(429, {}), 429, 'esperar'],
      [jsonResponse(403, {}), 502, '(403)'],
      [jsonResponse(500, {}), 502, '(500)'],
      [jsonResponse(200, { error: 'x' }), 502, 'Resposta inesperada'],
      [new TypeError('fetch failed'), 502, 'Não foi possível falar com o Moxfield'],
    ]
    for (const [answer, status, text] of cases) {
      const { cache, calls } = memoryCache()
      const { deps } = moxfieldDeps({
        cache,
        fetch: async () => {
          if (answer instanceof Error) throw answer
          return answer
        },
      })
      const res = await importDeck({ url: link }, source, deps)
      expect(res.status).toBe(status)
      expect(res.body.error).toContain(text)
      expect(calls.put).toBe(0)
    }
  })
})

describe('importDeck: Archidekt', () => {
  it('busca o deck pela API, sem limite de pedidos, e guarda no cache', async () => {
    const urls: string[] = []
    const { cache, store } = memoryCache()
    const res = await importDeck({ url: 'https://archidekt.com/decks/7031486/buffs' }, archidektSource, {
      fetch: async (url) => {
        urls.push(String(url))
        return jsonResponse(200, archidekt)
      },
      cache,
      now: () => NOW,
    })
    expect(urls).toEqual(['https://archidekt.com/api/decks/7031486/'])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ platform: 'archidekt', name: 'Buffs by Hans', cached: false })
    expect(parseArenaDecklist(res.body.decklist!).mainCount).toBe(100)
    expect(store.has('archidekt:7031486')).toBe(true)
  })

  it('só aceita links de deck do Archidekt', async () => {
    const neverFetch = async () => { throw new Error('não deveria buscar') }
    for (const url of ['https://moxfield.com/decks/abc', 'https://www.ligamagic.com.br/?view=dks/deck&id=1', 'Sol Ring']) {
      const res = await importDeck({ url }, archidektSource, { fetch: neverFetch })
      expect(res.status).toBe(400)
      expect(res.body.error).toContain('deck do Archidekt')
    }
  })

  it('responde com erro em português para deck privado, falha de rede e resposta estranha', async () => {
    const run = (fetchImpl: typeof fetch) => importDeck({ url: 'archidekt.com/decks/1' }, archidektSource, { fetch: fetchImpl })
    expect(await run(async () => jsonResponse(404, { error: 'Deck not found.' })))
      .toMatchObject({ status: 404, body: { error: expect.stringContaining('privado') } })
    expect((await run(async () => { throw new TypeError('fetch failed') })).status).toBe(502)
    expect((await run(async () => jsonResponse(500, {}))).status).toBe(502)
    expect((await run(async () => jsonResponse(200, { detail: 'x' }))).status).toBe(502)
  })
})

describe('handleImportRequest', () => {
  const post = (body: string) => new Request('https://x.supabase.co/functions/v1/importar-moxfield', { method: 'POST', body })

  it('responde ao preflight do CORS e recusa outros métodos', async () => {
    const { deps } = moxfieldDeps()
    const pre = await handleImportRequest(new Request('https://x', { method: 'OPTIONS' }), moxfieldSource('ua'), deps)
    expect(pre.status).toBe(200)
    expect(pre.headers.get('access-control-allow-origin')).toBe('*')
    expect((await handleImportRequest(new Request('https://x'), moxfieldSource('ua'), deps)).status).toBe(405)
  })

  it('lê { url, refresh } e responde em JSON com CORS', async () => {
    const { deps } = moxfieldDeps()
    const res = await handleImportRequest(post(JSON.stringify({ url: 'moxfield.com/decks/abc', refresh: true })), moxfieldSource('ua'), deps)
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(await res.json()).toMatchObject({ platform: 'moxfield', name: 'Tymna Thrasios', cached: false })
  })

  it('corpo inválido vira link não reconhecido', async () => {
    const { deps } = moxfieldDeps()
    for (const body of ['não é json', 'null', '"texto"']) {
      const res = await handleImportRequest(post(body), moxfieldSource('ua'), deps)
      expect(res.status).toBe(400)
    }
  })

  it('nunca devolve o user-agent na resposta', async () => {
    const { deps } = moxfieldDeps()
    const res = await handleImportRequest(post(JSON.stringify({ url: 'moxfield.com/decks/abc' })), moxfieldSource('ua-secreto-123'), deps)
    expect(await res.text()).not.toContain('ua-secreto-123')
  })
})

describe('supabase-store', () => {
  /** Guarda os pedidos ao banco e responde com `answers`, na ordem. */
  function fakeRest(answers: unknown[]) {
    const calls: { url: string; method: string; headers: Headers; body?: unknown }[] = []
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : undefined })
      return jsonResponse(200, answers.shift() ?? null)
    }) as typeof fetch
    return { calls, fetchImpl }
  }

  it('lê e grava o cache pela API do banco, com a chave service_role, e apaga as linhas com mais de 1 dia', async () => {
    const { calls, fetchImpl } = fakeRest([[{ name: 'N', decklist: 'Deck\n1 X', fetched_at: '2026-12-11T11:59:00+00:00' }], null, null])
    const cache = supabaseCache('https://p.supabase.co', 'chave-service', fetchImpl)

    expect(await cache.get('moxfield', 'AbC-1')).toEqual({ name: 'N', decklist: 'Deck\n1 X', fetchedAt: '2026-12-11T11:59:00+00:00' })
    await cache.put('moxfield', 'AbC-1', { name: null, decklist: 'Deck\n1 X', fetchedAt: NOW.toISOString() })

    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual([
      'GET https://p.supabase.co/rest/v1/deck_import_cache?platform=eq.moxfield&deck_id=eq.AbC-1&select=name,decklist,fetched_at',
      'POST https://p.supabase.co/rest/v1/deck_import_cache?on_conflict=platform,deck_id',
      `DELETE https://p.supabase.co/rest/v1/deck_import_cache?fetched_at=lt.${encodeURIComponent('2026-12-10T12:00:00.000Z')}`,
    ])
    for (const c of calls) {
      expect(c.headers.get('apikey')).toBe('chave-service')
      expect(c.headers.get('authorization')).toBe('Bearer chave-service')
    }
    expect(calls[1]!.headers.get('prefer')).toBe('resolution=merge-duplicates,return=minimal')
    expect(calls[1]!.body).toEqual({ platform: 'moxfield', deck_id: 'AbC-1', name: null, decklist: 'Deck\n1 X', fetched_at: NOW.toISOString() })
  })

  it('cache vazio devolve null; erro do banco vira exceção', async () => {
    expect(await supabaseCache('https://p', 'k', fakeRest([[]]).fetchImpl).get('archidekt', '1')).toBeNull()
    const failing = (async () => new Response('erro', { status: 401 })) as unknown as typeof fetch
    await expect(supabaseCache('https://p', 'k', failing).get('archidekt', '1')).rejects.toThrow('banco respondeu 401')
  })

  it('o limite reserva a vez no banco: -1 é fila cheia; senão espera e libera', async () => {
    const { calls, fetchImpl } = fakeRest([-1, 0, 20])
    const throttle = supabaseThrottle('https://p.supabase.co', 'k', 'moxfield', 1500, 10_000, fetchImpl)
    expect(await throttle()).toBe(false)
    expect(await throttle()).toBe(true)
    const start = Date.now()
    expect(await throttle()).toBe(true)
    expect(Date.now() - start).toBeGreaterThanOrEqual(15)
    expect(calls[0]).toMatchObject({ method: 'POST', url: 'https://p.supabase.co/rest/v1/rpc/reserve_deck_import_slot', body: { platform: 'moxfield', interval_ms: 1500, max_wait_ms: 10_000 } })
  })

  it('resposta estranha do limite vira exceção (e a importação não busca)', async () => {
    await expect(supabaseThrottle('https://p', 'k', 'moxfield', 1500, 10_000, fakeRest(['x']).fetchImpl)()).rejects.toThrow()
  })
})
