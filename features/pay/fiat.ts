// Local money: the currencies a charge can be priced in, and how they print.
// No network or native imports, so the ledger and the widget can use it anywhere.

export type Fiat = 'ngn' | 'usd' | 'kes' | 'ghs' | 'zar' | 'eur' | 'gbp' | 'inr' | 'brl' | 'php' | 'idr' | 'mxn'

export const FIAT_SYMBOL: Record<Fiat, string> = {
  ngn: '₦', usd: '$', kes: 'KSh ', ghs: 'GH₵', zar: 'R', eur: '€', gbp: '£', inr: '₹', brl: 'R$', php: '₱', idr: 'Rp', mxn: 'MX$',
}
export const formatFiat = (fiat: Fiat, n: number) =>
  `${FIAT_SYMBOL[fiat]}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
