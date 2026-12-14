import { getAddMemoInstruction } from '@solana-program/memo'
import { createHash } from 'react-native-quick-crypto'
import type { Instruction } from '@solana/kit'
import { BRAND } from '@/constants/brand'

// Recording a report: the SHA-256 of its CSV goes into a memo on Solana, signed
// by the wallet it covers. Anyone holding the CSV can later hash it and compare,
// which shows the records existed in this form on that date.

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

export function recordMemo(year: number, hash: string): string {
  return `${BRAND.name} ${year} report sha256:${hash}`
}

export function recordInstruction(year: number, hash: string): Instruction {
  return getAddMemoInstruction({ memo: recordMemo(year, hash) })
}
