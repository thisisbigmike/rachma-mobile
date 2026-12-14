// What the wallet holds now, as the API's /holdings returns it (server/src/holdings.ts).

export type Holding = {
  mint: string
  symbol: string
  name: string
  image: string | null
  amount: number
  priceUsd: number | null
  valueUsd: number | null
  liquidityUsd: number | null
  change1h: number | null
  change24h: number | null
  volume1h: number | null
  volume24h: number | null
  buyers1h: number | null
  sellers1h: number | null
}

export type Holdings = { address: string; fetchedAt: string; holdings: Holding[] }
