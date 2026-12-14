import { cg, liveTokens } from './coingecko.js'

// Price alerts on any Solana token CoinGecko covers: find a token, then check
// its price, pool liquidity and biggest holder for the phone's watcher.

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export type FoundToken = { mint: string; symbol: string; name: string; image: string | null; priceUsd: number | null; liquidityUsd: number | null }

type Pool = {
  attributes: { reserve_in_usd?: string | null }
  relationships?: { base_token?: { data?: { id: string } } }
}

// By name, symbol or pasted mint address: CoinGecko's on-chain pool search,
// one row per token (its deepest pool), then live token data for the result.
export async function searchTokens(query: string): Promise<FoundToken[]> {
  const q = query.trim()
  if (!q) return []
  let mints: string[]
  if (MINT_RE.test(q)) {
    mints = [q]
  } else {
    const body = (await cg('/onchain/search/pools', { query: q, network: 'solana', page: 1 })) as { data?: Pool[] }
    const best = new Map<string, number>()
    for (const p of body.data ?? []) {
      const id = p.relationships?.base_token?.data?.id ?? ''
      const mint = id.startsWith('solana_') ? id.slice('solana_'.length) : null
      if (!mint) continue
      const reserve = Number(p.attributes.reserve_in_usd ?? 0)
      if (!best.has(mint) || reserve > best.get(mint)!) best.set(mint, reserve)
    }
    mints = [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([m]) => m)
  }
  if (!mints.length) return []
  const live = await liveTokens(mints)
  const byMint = new Map(live.map((t) => [t.mint, t]))
  return mints
    .map((m) => byMint.get(m))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({ mint: t.mint, symbol: t.symbol, name: t.name, image: t.image, priceUsd: t.priceUsd, liquidityUsd: t.liquidityUsd }))
    // Real tokens have deep pools; lookalikes with the same name rarely do.
    .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
}

export type WatchReading = {
  mint: string
  symbol: string
  image: string | null
  priceUsd: number | null
  liquidityUsd: number | null
  change24h: number | null
  // The biggest single holder's share, leaving out pools and exchanges.
  topHolderPct: number | null
}

type Holder = { label?: string | null; percentage: string }

export function biggestHolderPct(holders: Holder[]): number | null {
  const shares = holders.filter((h) => !h.label).map((h) => Number(h.percentage)).filter((n) => Number.isFinite(n))
  return shares.length ? Math.max(...shares) : null
}

async function topHolderPct(mint: string): Promise<number | null> {
  try {
    const body = (await cg(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: 20 })) as {
      data?: { attributes?: { holders?: Holder[] } }
    }
    return biggestHolderPct(body.data?.attributes?.holders ?? [])
  } catch {
    return null
  }
}

// Current readings for the watched tokens. Holder shares only for tokens with a
// holder alert, since they cost one call per token.
export async function readWatched(mints: string[], withHolders: string[]): Promise<WatchReading[]> {
  const live = await liveTokens(mints)
  const holders = new Map(await Promise.all(withHolders.map(async (m) => [m, await topHolderPct(m)] as const)))
  return live.map((t) => ({
    mint: t.mint,
    symbol: t.symbol,
    image: t.image,
    priceUsd: t.priceUsd,
    liquidityUsd: t.liquidityUsd,
    change24h: t.change24h,
    topHolderPct: holders.get(t.mint) ?? null,
  }))
}
