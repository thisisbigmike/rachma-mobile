// "$1,234.56", "-$12.00", or "$0.0042" for small amounts.
export function formatUsd(value: number | null): string {
  if (value === null) return 'no price'
  const abs = Math.abs(value)
  const digits = abs > 0 && abs < 0.01 ? 4 : 2
  const text = abs.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
  return `${value < 0 ? '-' : ''}$${text}`
}

// A signed USD change: "+$350.00" or "-$50.00".
export function formatGain(value: number): string {
  return `${value > 0 ? '+' : ''}${formatUsd(value)}`
}

// Token amounts without float noise: "1,500", "0.25", "0.000012".
export function formatAmount(value: number): string {
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 4 : 8
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}
