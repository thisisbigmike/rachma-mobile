import { BRAND } from '@/constants/brand'
import type { History } from '@/features/history/history-types'
import { summarize, yearBounds } from '@/features/pnl/pnl-engine'
import { formatAmount, formatGain, formatUsd } from '@/utils/format-usd'

// The year's records as a CSV for a spreadsheet, and as an HTML page that
// expo-print turns into a PDF.

const LABEL = { trade: 'Swap', received: 'Received', sent: 'Sent' }

const cell = (v: string | number | null) => {
  const s = v === null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function symbolOf(history: History, mint: string): string {
  return history.tokens[mint]?.symbol ?? `${mint.slice(0, 4)}…${mint.slice(-4)}`
}

export function toCsv(history: History, year: number): string {
  const [start, end] = yearBounds(year)
  const sales = new Map(summarize(history.events, year).sales.map((s) => [`${s.signature}:${s.mint}`, s]))
  const rows = [
    ['date_utc', 'signature', 'type', 'token', 'mint', 'amount', 'usd_value', 'price_source', 'cost_usd', 'pnl_usd'],
  ]
  for (const e of history.events) {
    if (e.timestamp < start || e.timestamp >= end) continue
    for (const leg of e.legs) {
      const s = sales.get(`${e.signature}:${leg.mint}`)
      rows.push([
        new Date(e.timestamp * 1000).toISOString(),
        e.signature,
        LABEL[e.kind],
        symbolOf(history, leg.mint),
        leg.mint,
        String(leg.amount),
        leg.usd === null ? '' : leg.usd.toFixed(2),
        leg.priceFrom ?? 'none',
        s?.cost == null ? '' : s.cost.toFixed(2),
        s?.pnl == null ? '' : s.pnl.toFixed(2),
      ])
    }
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n'
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function toHtml(history: History, year: number, recordedHash?: string): string {
  const s = summarize(history.events, year)
  const tokens = s.byToken
    .map(
      (t) =>
        `<tr><td>${esc(symbolOf(history, t.mint))}</td><td>${t.sales}</td><td>${formatUsd(t.proceeds)}</td><td>${formatUsd(t.cost)}</td><td>${formatGain(t.pnl)}</td></tr>`,
    )
    .join('')
  const sales = s.sales
    .map(
      (x) =>
        `<tr><td>${new Date(x.timestamp * 1000).toISOString().slice(0, 10)}</td><td>${formatAmount(x.amount)} ${esc(symbolOf(history, x.mint))}</td><td>${formatUsd(x.proceeds)}</td><td>${x.cost === null ? 'unknown' : formatUsd(x.cost)}</td><td>${x.pnl === null ? 'incomplete' : formatGain(x.pnl)}</td></tr>`,
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:-apple-system,Roboto,sans-serif;color:#111;margin:32px;font-size:12px}
h1{font-size:22px;margin:0}h2{font-size:15px;margin:24px 0 8px}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}
.k{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:16px}.k div{border:1px solid #ddd;border-radius:8px;padding:10px}
.k b{display:block;font-size:16px}.m{color:#666}
</style></head><body>
<h1>${BRAND.name} · ${year} trading report</h1>
<p class="m">Wallet ${esc(history.address)} · Values in USD at the time of each transaction · Generated ${new Date().toISOString().slice(0, 10)}</p>
<div class="k">
<div>Realized profit and loss<b>${formatGain(s.net)}</b></div><div>Profit<b>${formatUsd(s.profit)}</b></div><div>Loss<b>${formatUsd(s.loss)}</b></div>
<div>Sale proceeds<b>${formatUsd(s.proceeds)}</b></div><div>Cost of what was sold<b>${formatUsd(s.cost)}</b></div><div>Sales<b>${s.sales.length}</b></div>
</div>
${s.incomplete ? `<p>${s.incomplete} sale${s.incomplete === 1 ? '' : 's'} left out of the totals: no price, or the tokens arrived before this wallet's history starts.</p>` : ''}
<h2>By token</h2><table><tr><th>Token</th><th>Sales</th><th>Proceeds</th><th>Cost</th><th>Profit or loss</th></tr>${tokens}</table>
<h2>Every sale</h2><table><tr><th>Date</th><th>Sold</th><th>Proceeds</th><th>Cost</th><th>Profit or loss</th></tr>${sales}</table>
<p class="m">Cost is first in, first out per token. Network fees are not included. Prices come from CoinGecko; a swap's value is taken from its SOL or stablecoin side when it has one. Data by CoinGecko API.</p>
${recordedHash ? `<p class="m">This report's CSV has SHA-256 ${recordedHash}, recorded on Solana.</p>` : ''}
</body></html>`
}
