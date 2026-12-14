import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Notifications from 'expo-notifications'
import { formatFiat, type Charge } from '@/features/pay/pay-api'

// Charges still waiting for their USDC. The charge screen watches its own code,
// but the merchant may leave it or lock the phone, so open charges are kept here
// and the background watcher checks them too. Whichever sees the payment first
// tells the merchant, once.

export type OpenCharge = Pick<Charge, 'reference' | 'fiat' | 'fiatAmount' | 'usdc'> & { label?: string; createdAt: number }

const KEY = 'pay.open'
// A code nobody paid within a day is not coming back.
const KEEP_MS = 24 * 60 * 60 * 1000

export async function loadOpenCharges(): Promise<OpenCharge[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as OpenCharge[]
    return list.filter((c) => Date.now() - c.createdAt < KEEP_MS)
  } catch {
    return []
  }
}

export async function rememberCharge(charge: Charge, label?: string): Promise<void> {
  const list = await loadOpenCharges()
  const open: OpenCharge = { reference: charge.reference, fiat: charge.fiat, fiatAmount: charge.fiatAmount, usdc: charge.usdc, label, createdAt: Date.now() }
  await AsyncStorage.setItem(KEY, JSON.stringify([open, ...list.filter((c) => c.reference !== charge.reference)]))
}

// Drops the charge; true only for the caller that removed it, so one notification.
export async function forgetCharge(reference: string): Promise<boolean> {
  const list = await loadOpenCharges()
  const rest = list.filter((c) => c.reference !== reference)
  await AsyncStorage.setItem(KEY, JSON.stringify(rest))
  return rest.length < list.length
}

export async function notifyPaid(charge: OpenCharge, signature: string | null): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Payment received: ${formatFiat(charge.fiat, charge.fiatAmount)}`,
      body: `${charge.usdc} USDC is in your wallet${charge.label ? ` for ${charge.label}` : ''}.`,
      data: { screen: 'now', tx: signature },
    },
    trigger: { channelId: 'payments' },
  })
}

// For the charge screen: the payment it just saw, told once.
export async function settleCharge(reference: string, signature: string | null): Promise<void> {
  const charge = (await loadOpenCharges()).find((c) => c.reference === reference)
  if (charge && (await forgetCharge(reference))) await notifyPaid(charge, signature)
}

// For the background watcher: every open charge, checked once.
export async function checkOpenCharges(isPaid: (reference: string) => Promise<{ paid: boolean; signature: string | null }>): Promise<void> {
  for (const charge of await loadOpenCharges()) {
    const status = await isPaid(charge.reference).catch(() => null)
    if (status?.paid && (await forgetCharge(charge.reference))) await notifyPaid(charge, status.signature)
  }
}
