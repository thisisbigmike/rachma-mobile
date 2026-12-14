import AsyncStorage from '@react-native-async-storage/async-storage'

// Price alerts on any token: what the user watches and the lines they set.
// Plain functions so the background watcher can use them without React.

export type Rule = 'priceAbove' | 'priceBelow' | 'liquidityBelow' | 'holderAbove'
export const RULES: Rule[] = ['priceAbove', 'priceBelow', 'liquidityBelow', 'holderAbove']

export type WatchItem = {
  mint: string
  symbol: string
  image: string | null
  priceAbove?: number
  priceBelow?: number
  liquidityBelow?: number
  // The biggest single holder's share of supply, in percent.
  holderAbove?: number
  // When each rule last notified, so a crossed line doesn't repeat every check.
  fired?: Partial<Record<Rule, number>>
}

export type Reading = {
  mint: string
  symbol: string
  image: string | null
  priceUsd: number | null
  liquidityUsd: number | null
  change24h: number | null
  topHolderPct: number | null
}

const KEY = 'watch.list'
export const REPEAT_MS = 6 * 60 * 60 * 1000

export async function loadWatchlist(): Promise<WatchItem[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as WatchItem[]
  } catch {
    return []
  }
}

export async function saveWatchlist(items: WatchItem[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(items))
}

const usd = (n: number) =>
  n >= 1 ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : `$${n.toPrecision(3)}`

// The lines this reading has crossed, each with the notification's words.
export function crossed(item: WatchItem, r: Reading): { rule: Rule; title: string; body: string }[] {
  const out: { rule: Rule; title: string; body: string }[] = []
  const name = r.symbol || item.symbol
  if (r.priceUsd !== null) {
    if (item.priceAbove !== undefined && r.priceUsd >= item.priceAbove)
      out.push({ rule: 'priceAbove', title: `${name} is above ${usd(item.priceAbove)}`, body: `It's at ${usd(r.priceUsd)} now.` })
    if (item.priceBelow !== undefined && r.priceUsd <= item.priceBelow)
      out.push({ rule: 'priceBelow', title: `${name} fell below ${usd(item.priceBelow)}`, body: `It's at ${usd(r.priceUsd)} now.` })
  }
  if (item.liquidityBelow !== undefined && r.liquidityUsd !== null && r.liquidityUsd <= item.liquidityBelow)
    out.push({
      rule: 'liquidityBelow',
      title: `${name}'s liquidity dropped below ${usd(item.liquidityBelow)}`,
      body: `Its pools hold ${usd(r.liquidityUsd)}. Selling may move the price a lot.`,
    })
  if (item.holderAbove !== undefined && r.topHolderPct !== null && r.topHolderPct >= item.holderAbove)
    out.push({
      rule: 'holderAbove',
      title: `One wallet holds ${r.topHolderPct.toFixed(1)}% of ${name}`,
      body: `That's above your ${item.holderAbove}% line. One big seller can crash the price.`,
    })
  return out
}

// Crossed lines that haven't notified in the last six hours.
export function due(item: WatchItem, r: Reading, now = Date.now()) {
  return crossed(item, r).filter((c) => now - (item.fired?.[c.rule] ?? 0) >= REPEAT_MS)
}

export const hasHolderRule = (i: WatchItem) => i.holderAbove !== undefined
