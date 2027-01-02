/**
 * Render-review setup hook for Coin Collector Companion (read by the AI Orchestrator's
 * render-capture.mjs; see .claude/verify.json "render").
 *
 * What it starts (start(), once per side, before the dev server):
 *   - A throwaway Postgres 16 container (`docker run --rm`, unique name, label
 *     orchestrator-render=ccc, bound to 127.0.0.1 on a free port). Never the Neon database:
 *     DATABASE_URL is always this container, and the worktree has no apps/api/.env.
 *   - It returns env for the "render" launch configuration, whose command runs
 *     dev-stack.sh (next to this file) in the worktree: shared build, prisma generate,
 *     prisma migrate deploy, api build, the API on CCC_RENDER_API_PORT (in the dev server's
 *     process group, so it dies with it), then `next dev` on $PORT.
 *   - stop() removes the container. Nothing else outlives the capture.
 *
 * How it signs in:
 *   The web app keeps its JWT access token in localStorage ("ccc-auth-token") and RequireAuth
 *   only checks that it is there. seed() registers four test users through the real API
 *   (POST /auth/register, /auth/login; throwaway addresses, fixed test password), then writes
 *   the access token into localStorage before the target route is opened. Tokens are cached
 *   per side and refreshed after 10 minutes (they expire after 15; login is throttled 5/min).
 *
 * Data (inserted once per side with psql inside the container, after migrations):
 *   - 30 approved USA "Lincoln Wheat Cent" coins: 1941-1945 and 1946-1950, mint marks
 *     none/D/S, and one approved 1999 Delaware "50 State Quarters" coin in no set.
 *   - Coin photos, only when the database has the per-side photo columns (the original branch
 *     may not): inline data: SVG discs marked O or R, so nothing loads from Wikimedia.
 *       1941   both sides, same source and licence ("Images:" caption)
 *       1941-D obverse only
 *       1941-S reverse only (the shown side flips to the reverse)
 *       1945   one combined two-sided photo, obverse on the left
 *       1945-D both sides, different licences
 *       1999 Delaware quarter: defaultSide reverse, reverse photo only
 *     Every other coin has no photo.
 *   - 2 canonical sets: "Lincoln Wheat Cents 1941-1945" and "... 1946-1950" (15 coins each).
 *   - Owner (render-owner@example.com):
 *       OWNER_SET     "Wheat Cents 1941-1945", 15 coins, 8 owned (1945 none owned), no min grade
 *       MIN_GRADE_SET "Wheat Cents 1946-1950", 15 coins, min grade VF, 6 owned:
 *                     F, VG and ungraded below VF (to upgrade), XF, VF, AU meeting it
 *       EMPTY_SET     "Empty set", no coins
 *       SHARED_SET    "Wheat Cents 1941-1945, shared", OWNER_SET's 15 coins (8 owned), no min grade
 *   - Visitor (render-visitor@example.com): owns 3 of OWNER_SET's coins, no sets.
 *   - Melt (render-melt@example.com): no sets; owns 3 silver Morgan dollars (1921), 1 silver
 *     Washington quarter (1964) and 1 gold Indian Head half eagle (1909). Their metal columns
 *     and the two spot prices (silver now, gold 10 days old, so stale) are written only when the
 *     database has the melt columns (the original branch may not).
 *   - Circulation (render-circulation@example.com): 6 Presidential dollars (2011-2013, P and D),
 *     of which the four from 2012-2013 are collector only; owns 2011-P at F and 2012-P ungraded.
 *     `collectorOnly` and `circulationOnly` are written only when the database has them.
 *       CIRC_ON_SET   "Presidential dollars", all 6, min grade VF, switch on
 *       CIRC_OFF_SET  "Presidential dollars, all coins", all 6, switch off
 *       CIRC_NONE_SET "Collector dollars", the four collector-only coins, switch on
 *   - Shared progress: `shareProgress` is on for SHARED_SET, CIRC_ON_SET and CIRC_NONE_SET, only
 *     when the database has the column.
 *
 * The "render-set" alias: render targets open /sets/render-set, but the API validates set
 * ids as UUIDs. seed() installs a page.route on the API origin that rewrites "/render-set"
 * in request URLs to the fixture's real set UUID and that UUID back to "render-set" in GET
 * response bodies, so the page sees one set with id "render-set" (ownership checks included).
 *
 * Fixtures (render.fixtures in verify.json describes each):
 *   owner-set            owner, alias -> OWNER_SET
 *   owner-set-min-grade  owner, alias -> MIN_GRADE_SET
 *   owner-set-empty      owner, alias -> EMPTY_SET
 *   visitor-set          visitor, alias -> OWNER_SET (someone else's public set)
 *   set-load-error       owner, alias -> OWNER_SET, GET /sets/render-set/gaps answered with 500
 *   new-set-sources      owner; the canonical sets above and every user set exist
 *   owner-share-dialog   owner, alias -> SHARED_SET; opens the Share dialog once the page is ready
 *   owner-melt           melt user (/collection and the three coins' pages); alias -> OWNER_SET
 *   circulation-only-on            circulation user, alias -> CIRC_ON_SET
 *   circulation-only-off           circulation user, alias -> CIRC_OFF_SET
 *   circulation-only-none-counted  circulation user, alias -> CIRC_NONE_SET
 *   signed-out           nobody signed in (no token, no cookies); same data, no alias
 *
 * Adding a fixture: add rows to buildSql() if it needs new data (fixed UUIDs, ON CONFLICT DO
 * NOTHING), add an entry to FIXTURES, and describe it in verify.json's render.fixtures.
 */

import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const TOKEN_KEY = 'ccc-auth-token'
const ALIAS = 'render-set'
const PASSWORD = 'render-test-password-1'
const USERS = {
  owner: 'render-owner@example.com',
  visitor: 'render-visitor@example.com',
  melt: 'render-melt@example.com',
  circulation: 'render-circulation@example.com',
}
const PG = { user: 'render', password: 'render', db: 'ccc_render' }
const FIXED_TS = '2026-10-01 12:00:00'

// ── fixed ids (valid v4 UUIDs; the API's ParseUUIDPipe checks the format) ──────────────
const uuid = (group, n) => `7e57${group}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`
const OWNER_SET = uuid('5e70', 1)
const MIN_GRADE_SET = uuid('5e70', 2)
const EMPTY_SET = uuid('5e70', 3)
const CIRC_ON_SET = uuid('5e70', 4)
const CIRC_OFF_SET = uuid('5e70', 5)
const CIRC_NONE_SET = uuid('5e70', 6)
const SHARED_SET = uuid('5e70', 7)
const CANON_EARLY = uuid('ca70', 1)
const CANON_LATE = uuid('ca70', 2)

const FIXTURES = {
  'owner-set': { user: 'owner', setId: OWNER_SET },
  'owner-set-min-grade': { user: 'owner', setId: MIN_GRADE_SET },
  'owner-set-empty': { user: 'owner', setId: EMPTY_SET },
  'visitor-set': { user: 'visitor', setId: OWNER_SET },
  'set-load-error': { user: 'owner', setId: OWNER_SET, failGaps: true },
  'new-set-sources': { user: 'owner', setId: OWNER_SET },
  'owner-share-dialog': { user: 'owner', setId: SHARED_SET, openShare: true },
  'owner-melt': { user: 'melt', setId: OWNER_SET },
  'circulation-only-on': { user: 'circulation', setId: CIRC_ON_SET },
  'circulation-only-off': { user: 'circulation', setId: CIRC_OFF_SET },
  'circulation-only-none-counted': { user: 'circulation', setId: CIRC_NONE_SET },
  'signed-out': { user: null },
}

// ── module state (one module instance per side) ─────────────────────────────────────────
const state = { container: null, apiBase: null, dataReady: null, tokens: {} }

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
    s.on('error', reject)
  })
}

function docker(args, opts = {}) {
  const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...opts })
  return { code: r.status, out: ((r.stdout || '') + (r.stderr || '')).trim() }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function start() {
  if (docker(['info', '--format', '{{.ServerVersion}}']).code !== 0) {
    throw new Error('render setup needs Docker running (throwaway Postgres for the API)')
  }
  const pgPort = await freePort()
  const apiPort = await freePort()
  const name = `ccc-render-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
  const run = docker([
    'run', '-d', '--rm', '--name', name, '--label', 'orchestrator-render=ccc',
    '-e', `POSTGRES_USER=${PG.user}`, '-e', `POSTGRES_PASSWORD=${PG.password}`, '-e', `POSTGRES_DB=${PG.db}`,
    '-p', `127.0.0.1:${pgPort}:5432`, 'postgres:16-alpine',
  ], { timeout: 300000 })
  if (run.code !== 0) throw new Error(`could not start Postgres container: ${run.out.slice(-500)}`)
  state.container = name
  const stop = async () => {
    docker(['rm', '-f', name])
    state.container = null
  }

  // TCP readiness: the image's init phase only listens on the unix socket, so a TCP
  // answer means the final server is up.
  const deadline = Date.now() + 90000
  let ready = false
  while (Date.now() < deadline) {
    if (docker(['exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', PG.user, '-d', PG.db]).code === 0) {
      ready = true
      break
    }
    await sleep(1000)
  }
  if (!ready) {
    await stop()
    throw new Error('throwaway Postgres did not become ready within 90s')
  }

  state.apiBase = `http://localhost:${apiPort}/api/v1`
  return {
    env: {
      DATABASE_URL: `postgresql://${PG.user}:${PG.password}@127.0.0.1:${pgPort}/${PG.db}`,
      JWT_SECRET: 'render-secret-not-for-prod',
      NEXT_PUBLIC_API_URL: state.apiBase,
      CCC_RENDER_API_PORT: String(apiPort),
      CCC_RENDER_DEV_STACK: path.join(HERE, 'dev-stack.sh'),
      TRUST_PROXY_HOPS: '0',
      RESEND_API_KEY: '',
      EMAIL_LOG_RESET_LINKS: '',
      METALS_DEV_API_KEY: '',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    cookies: [],
    stop,
  }
}

// ── data ────────────────────────────────────────────────────────────────────────────────

const MINTS = ['', 'D', 'S']
const q = (s) => (s === null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`)

function coinsFor(fromYear, toYear, startN) {
  const out = []
  let n = startN
  for (let year = fromYear; year <= toYear; year++) {
    for (const mint of MINTS) out.push({ id: uuid('c011', n++), year, mint })
  }
  return out
}

const EARLY = coinsFor(1941, 1945, 1) // 15 coins, OWNER_SET
const LATE = coinsFor(1946, 1950, 101) // 15 coins, MIN_GRADE_SET
const pick = (list, year, mint) => list.find((c) => c.year === year && c.mint === mint).id
const DELAWARE = uuid('c011', 900) // 1999 Delaware quarter, in no set

// Silver and gold coins of the melt user, in no set. `metal` etc. go in through meltSql().
const MELT_COINS = [
  {
    id: uuid('c011', 901), denomination: 'Dollar', year: 1921, name: 'Morgan Dollar',
    diameterMm: 38.1, weightG: 26.73, material: 'Silver (90% silver, 10% copper)',
    metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734, quantity: 3,
  },
  {
    id: uuid('c011', 902), denomination: 'Quarter', year: 1964, name: 'Washington Quarter',
    diameterMm: 24.3, weightG: 6.25, material: 'Silver (90% silver, 10% copper)',
    metal: 'silver', purity: 0.9, pureMetalOzt: 0.1808, quantity: 1,
  },
  {
    id: uuid('c011', 903), denomination: 'Half Eagle', year: 1909, name: 'Indian Head Half Eagle',
    diameterMm: 21.6, weightG: 8.359, material: 'Gold (90% gold, 10% copper)',
    metal: 'gold', purity: 0.9, pureMetalOzt: 0.2419, quantity: 1,
  },
]

// The circulation user's coins. `collectorOnly` goes in through circulationSql().
const DOLLARS = [
  { id: uuid('c011', 911), year: 2011, mint: 'P', variety: 'Andrew Johnson', collectorOnly: false },
  { id: uuid('c011', 912), year: 2011, mint: 'D', variety: 'Andrew Johnson', collectorOnly: false },
  { id: uuid('c011', 913), year: 2012, mint: 'P', variety: 'Chester A. Arthur', collectorOnly: true },
  { id: uuid('c011', 914), year: 2012, mint: 'D', variety: 'Chester A. Arthur', collectorOnly: true },
  { id: uuid('c011', 915), year: 2013, mint: 'P', variety: 'William McKinley', collectorOnly: true },
  { id: uuid('c011', 916), year: 2013, mint: 'D', variety: 'William McKinley', collectorOnly: true },
]
const COLLECTOR_DOLLARS = DOLLARS.filter((c) => c.collectorOnly)

// Inline SVG photos (no network): a disc marked with a letter, or two discs side by side (2:1).
const svgUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
const disc = (cx, label, fill) =>
  `<circle cx="${cx}" cy="100" r="92" fill="${fill}" stroke="#5b4a2f" stroke-width="6"/>` +
  `<text x="${cx}" y="128" font-family="Georgia,serif" font-size="88" text-anchor="middle" fill="#3b2f1c">${label}</text>`
const sidePhoto = (label, fill) =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${disc(100, label, fill)}</svg>`)
const PHOTO = {
  obverse: sidePhoto('O', '#d9a066'),
  reverse: sidePhoto('R', '#c8b07a'),
  combined: svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200">${disc(100, 'O', '#d9a066')}${disc(300, 'R', '#c8b07a')}</svg>`,
  ),
}

// Per-side photo columns, guarded: the same hook seeds the original branch, which lacks them.
function photoSql() {
  const set = (id, cols) =>
    `    UPDATE "Coin" SET ${Object.entries(cols)
      .map(([k, v]) => `"${k}" = ${q(v)}`)
      .join(', ')} WHERE id = ${q(id)};`
  const side = (name, url, source, license) => ({
    [`${name}ImageUrl`]: url,
    [`${name}ImageSource`]: source,
    [`${name}ImageLicense`]: license,
  })
  const updates = [
    set(pick(EARLY, 1941, ''), {
      ...side('obverse', PHOTO.obverse, 'Wikimedia Commons', 'CC BY-SA 4.0'),
      ...side('reverse', PHOTO.reverse, 'Wikimedia Commons', 'CC BY-SA 4.0'),
    }),
    set(pick(EARLY, 1941, 'D'), side('obverse', PHOTO.obverse, 'Wikimedia Commons', 'CC BY-SA 4.0')),
    set(pick(EARLY, 1941, 'S'), side('reverse', PHOTO.reverse, 'Wikimedia Commons', 'CC BY-SA 4.0')),
    set(pick(EARLY, 1945, ''), {
      ...side('combined', PHOTO.combined, 'United States Mint', 'Public domain'),
      combinedObverseHalf: 'left',
    }),
    set(pick(EARLY, 1945, 'D'), {
      ...side('obverse', PHOTO.obverse, 'Wikimedia Commons', 'CC BY-SA 4.0'),
      ...side('reverse', PHOTO.reverse, 'Wikimedia Commons', 'CC0'),
    }),
    set(DELAWARE, { defaultSide: 'reverse', ...side('reverse', PHOTO.reverse, 'United States Mint', 'Public domain') }),
  ]
  return [
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns`,
    `  WHERE table_name = 'Coin' AND column_name = 'obverseImageUrl') THEN`,
    ...updates,
    `END IF; END $$;`,
  ]
}

// Metal columns and spot prices, guarded like photoSql(): the original branch lacks them.
function meltSql() {
  const price = (n, metal, usd, fetchedAt) =>
    `    INSERT INTO "SpotPrice" (id, metal, "pricePerOztUsd", "fetchedAt", source) VALUES ` +
    `(${q(uuid('5b07', n))}, ${q(metal)}, ${usd}, ${fetchedAt}, 'metals.dev') ON CONFLICT DO NOTHING;`
  return [
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns`,
    `  WHERE table_name = 'Coin' AND column_name = 'metal') THEN`,
    ...MELT_COINS.map(
      (c) =>
        `    UPDATE "Coin" SET metal = ${q(c.metal)}, purity = ${c.purity}, "pureMetalOzt" = ${c.pureMetalOzt} WHERE id = ${q(c.id)};`,
    ),
    price(1, 'silver', 42.04, 'now()'),
    price(2, 'gold', 4000, `now() - interval '10 days'`),
    `END IF; END $$;`,
  ]
}

// The collector-only mark and the set switch, guarded like meltSql(): the original branch lacks
// both columns (one migration adds them together).
function circulationSql() {
  const ids = (list) => list.map(q).join(', ')
  return [
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns`,
    `  WHERE table_name = 'UserSet' AND column_name = 'circulationOnly') THEN`,
    `    UPDATE "Coin" SET "collectorOnly" = true WHERE id IN (${ids(COLLECTOR_DOLLARS.map((c) => c.id))});`,
    `    UPDATE "UserSet" SET "circulationOnly" = true WHERE id IN (${ids([CIRC_ON_SET, CIRC_NONE_SET])});`,
    `END IF; END $$;`,
  ]
}

// The "Show my progress" switch, guarded like circulationSql(): the original branch lacks the column.
function shareProgressSql() {
  const ids = [SHARED_SET, CIRC_ON_SET, CIRC_NONE_SET].map(q).join(', ')
  return [
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns`,
    `  WHERE table_name = 'UserSet' AND column_name = 'shareProgress') THEN`,
    `    UPDATE "UserSet" SET "shareProgress" = true WHERE id IN (${ids});`,
    `END IF; END $$;`,
  ]
}

function buildSql() {
  const owner = `(SELECT id FROM "User" WHERE email = ${q(USERS.owner)})`
  const visitor = `(SELECT id FROM "User" WHERE email = ${q(USERS.visitor)})`
  const melt = `(SELECT id FROM "User" WHERE email = ${q(USERS.melt)})`
  const circulation = `(SELECT id FROM "User" WHERE email = ${q(USERS.circulation)})`
  const lines = ['BEGIN;']

  for (const c of [...EARLY, ...LATE]) {
    const steel = c.year === 1943
    lines.push(
      `INSERT INTO "Coin" (id, country, denomination, year, "mintMark", variety, name, "diameterMm", "weightG", material, "isKeyDate", status, "createdAt", "updatedAt") VALUES ` +
        `(${q(c.id)}, 'USA', 'Cent', ${c.year}, ${q(c.mint)}, '', 'Lincoln Wheat Cent', 19.05, ${steel ? 2.7 : 3.11}, ${q(steel ? 'Zinc-coated steel' : 'Bronze')}, false, 'approved', ${q(FIXED_TS)}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`,
    )
  }

  lines.push(
    `INSERT INTO "Coin" (id, country, denomination, year, "mintMark", variety, name, "diameterMm", "weightG", material, "isKeyDate", status, "createdAt", "updatedAt") VALUES ` +
      `(${q(DELAWARE)}, 'USA', 'Quarter', 1999, '', 'Delaware', '50 State Quarters', 24.26, 5.67, 'Copper-nickel clad copper', false, 'approved', ${q(FIXED_TS)}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`,
  )
  lines.push(...photoSql())

  for (const c of MELT_COINS) {
    lines.push(
      `INSERT INTO "Coin" (id, country, denomination, year, "mintMark", variety, name, "diameterMm", "weightG", material, "isKeyDate", status, "createdAt", "updatedAt") VALUES ` +
        `(${q(c.id)}, 'USA', ${q(c.denomination)}, ${c.year}, '', '', ${q(c.name)}, ${c.diameterMm}, ${c.weightG}, ${q(c.material)}, false, 'approved', ${q(FIXED_TS)}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`,
      `INSERT INTO "Ownership" ("userId", "coinId", quantity, "ownedAt") VALUES (${melt}, ${q(c.id)}, ${c.quantity}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`,
    )
  }
  lines.push(...meltSql())

  for (const c of DOLLARS) {
    lines.push(
      `INSERT INTO "Coin" (id, country, denomination, year, "mintMark", variety, name, "diameterMm", "weightG", material, "isKeyDate", status, "createdAt", "updatedAt") VALUES ` +
        `(${q(c.id)}, 'USA', 'Dollar', ${c.year}, ${q(c.mint)}, ${q(c.variety)}, 'Presidential Dollars', 26.5, 8.1, 'Manganese brass clad copper', false, 'approved', ${q(FIXED_TS)}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`,
    )
  }

  const canon = [
    [CANON_EARLY, 'Lincoln Wheat Cents 1941-1945', 'Every Lincoln Wheat Cent year and mint mark from 1941 to 1945.', EARLY, 1],
    [CANON_LATE, 'Lincoln Wheat Cents 1946-1950', 'Every Lincoln Wheat Cent year and mint mark from 1946 to 1950.', LATE, 101],
  ]
  for (const [id, name, desc, coins, base] of canon) {
    lines.push(`INSERT INTO "CanonicalSet" (id, name, description, source, "templateVersion") VALUES (${q(id)}, ${q(name)}, ${q(desc)}, 'seed-template', 'v1') ON CONFLICT DO NOTHING;`)
    coins.forEach((c, i) => {
      lines.push(`INSERT INTO "CanonicalSetCoin" (id, "canonicalSetId", "coinId", position) VALUES (${q(uuid('cc01', base + i))}, ${q(id)}, ${q(c.id)}, ${i}) ON CONFLICT DO NOTHING;`)
    })
  }

  const sets = [
    [owner, OWNER_SET, 'Wheat Cents 1941-1945', null, EARLY, 1],
    [owner, MIN_GRADE_SET, 'Wheat Cents 1946-1950', 'VF', LATE, 101],
    [owner, EMPTY_SET, 'Empty set', null, [], 0],
    [owner, SHARED_SET, 'Wheat Cents 1941-1945, shared', null, EARLY, 301],
    [circulation, CIRC_ON_SET, 'Presidential dollars', 'VF', DOLLARS, 201],
    [circulation, CIRC_OFF_SET, 'Presidential dollars, all coins', null, DOLLARS, 211],
    [circulation, CIRC_NONE_SET, 'Collector dollars', null, COLLECTOR_DOLLARS, 221],
  ]
  for (const [user, id, name, minGrade, coins, base] of sets) {
    lines.push(`INSERT INTO "UserSet" (id, "userId", name, "minGrade", "createdAt", "updatedAt") VALUES (${q(id)}, ${user}, ${q(name)}, ${minGrade ? `'${minGrade}'` : 'NULL'}, ${q(FIXED_TS)}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`)
    coins.forEach((c, i) => {
      lines.push(`INSERT INTO "UserSetCoin" (id, "userSetId", "coinId", position) VALUES (${q(uuid('5c01', base + i))}, ${q(id)}, ${q(c.id)}, ${i}) ON CONFLICT DO NOTHING;`)
    })
  }

  lines.push(...circulationSql())
  lines.push(...shareProgressSql())

  const owned = [
    // OWNER_SET and SHARED_SET: 1941 complete, 1942 two of three, 1943 one, 1944 two, 1945 none (8 of 15)
    [owner, pick(EARLY, 1941, ''), null], [owner, pick(EARLY, 1941, 'D'), null], [owner, pick(EARLY, 1941, 'S'), null],
    [owner, pick(EARLY, 1942, ''), null], [owner, pick(EARLY, 1942, 'D'), null],
    [owner, pick(EARLY, 1943, ''), null],
    [owner, pick(EARLY, 1944, 'D'), null], [owner, pick(EARLY, 1944, 'S'), null],
    // MIN_GRADE_SET (min VF): F, VG and ungraded need an upgrade; XF, VF, AU meet it
    [owner, pick(LATE, 1946, ''), 'F'], [owner, pick(LATE, 1946, 'D'), 'XF'],
    [owner, pick(LATE, 1947, ''), 'VG'], [owner, pick(LATE, 1947, 'S'), 'VF'],
    [owner, pick(LATE, 1948, 'D'), null], [owner, pick(LATE, 1949, ''), 'AU'],
    // visitor: 3 of OWNER_SET's coins
    [visitor, pick(EARLY, 1941, ''), null], [visitor, pick(EARLY, 1942, 'S'), 'VF'], [visitor, pick(EARLY, 1944, ''), null],
    // circulation: 2011-P below VF (to upgrade), 2012-P collector only
    [circulation, DOLLARS[0].id, 'F'], [circulation, DOLLARS[2].id, null],
  ]
  for (const [user, coinId, grade] of owned) {
    lines.push(`INSERT INTO "Ownership" ("userId", "coinId", grade, "ownedAt") VALUES (${user}, ${q(coinId)}, ${grade ? `'${grade}'` : 'NULL'}, ${q(FIXED_TS)}) ON CONFLICT DO NOTHING;`)
  }

  lines.push('COMMIT;')
  return lines.join('\n') + '\n'
}

async function api(pathname, body) {
  const res = await fetch(state.apiBase + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  })
  const text = await res.text()
  return { status: res.status, text }
}

async function ensureData() {
  if (!state.apiBase || !state.container) throw new Error('setup hook: start() did not run')
  if (!state.dataReady) {
    state.dataReady = (async () => {
      for (const email of Object.values(USERS)) {
        const r = await api('/auth/register', { email, password: PASSWORD })
        if (r.status !== 201 && r.status !== 200 && r.status !== 409) {
          throw new Error(`register ${email} failed: ${r.status} ${r.text.slice(0, 200)}`)
        }
      }
      const r = docker(['exec', '-i', state.container, 'psql', '-q', '-U', PG.user, '-d', PG.db, '-v', 'ON_ERROR_STOP=1'], { input: buildSql() })
      if (r.code !== 0) throw new Error(`seeding the throwaway database failed: ${r.out.slice(-800)}`)
    })()
    state.dataReady.catch(() => {
      state.dataReady = null
    })
  }
  return state.dataReady
}

async function tokenFor(user) {
  const cached = state.tokens[user]
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.token
  const r = await api('/auth/login', { email: USERS[user], password: PASSWORD })
  if (r.status !== 200) throw new Error(`login as ${user} failed: ${r.status} ${r.text.slice(0, 200)}`)
  const token = JSON.parse(r.text).accessToken
  state.tokens[user] = { token, at: Date.now() }
  return token
}

const STRIP_REQUEST = new Set(['if-none-match', 'if-modified-since', 'content-length', 'host'])
const STRIP_RESPONSE = new Set(['content-length', 'content-encoding', 'transfer-encoding', 'etag'])

async function installAlias(page, fx) {
  const origin = new URL(page.url()).origin
  const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }
  const apiPrefix = state.apiBase + '/'
  await page.route(
    (url) => url.href.startsWith(apiPrefix),
    async (route) => {
      const req = route.request()
      const url = req.url()
      const real = url.split(`/${ALIAS}`).join(`/${fx.setId}`)
      try {
        if (fx.failGaps && req.method() === 'GET' && new URL(url).pathname.endsWith(`/sets/${ALIAS}/gaps`)) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            headers: cors,
            body: JSON.stringify({ statusCode: 500, message: 'Internal server error' }),
          })
          return
        }
        if (req.method() !== 'GET') {
          await (real === url ? route.continue() : route.continue({ url: real }))
          return
        }
        const headers = {}
        for (const [k, v] of Object.entries(req.headers())) if (!STRIP_REQUEST.has(k)) headers[k] = v
        const res = await route.fetch({ url: real, headers })
        const body = (await res.text()).split(fx.setId).join(ALIAS)
        const outHeaders = {}
        for (const [k, v] of Object.entries(res.headers())) if (!STRIP_RESPONSE.has(k)) outHeaders[k] = v
        await route.fulfill({ status: res.status(), headers: { ...outHeaders, ...cors }, body })
      } catch {
        await route.abort().catch(() => {})
      }
    },
  )
}

// Runs in the page on the next navigation (the target route): opens the actions menu, then Share.
// On a branch without the Share item the menu just stays open.
function openShareDialog() {
  const find = (testId) => window.document.querySelector(`[data-testid="${testId}"]`)
  const timer = window.setInterval(() => {
    const item = find('set-editor-share-item')
    if (item) {
      window.clearInterval(timer)
      item.click()
      return
    }
    const trigger = find('set-editor-actions-trigger')
    if (trigger && trigger.getAttribute('aria-expanded') !== 'true') trigger.click()
  }, 100)
}

export async function seed({ page, fixture }) {
  const fx = FIXTURES[fixture]
  if (!fx) throw new Error(`setup hook: unknown fixture "${fixture}"`)
  await ensureData()
  if (!fx.user) {
    // Signed out: no access token and no refresh cookie, so the app can't silently sign in.
    await page.context().clearCookies()
    await page.evaluate((key) => window.localStorage.removeItem(key), TOKEN_KEY)
    return
  }
  const token = await tokenFor(fx.user)
  await page.evaluate(([key, value]) => window.localStorage.setItem(key, value), [TOKEN_KEY, token])
  await installAlias(page, fx)
  if (fx.openShare) await page.addInitScript(openShareDialog)
}
