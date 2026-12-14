import NfcManager, { Ndef, NfcTech } from 'react-native-nfc-manager'

// NFC tags: a merchant writes a charge's Solana Pay link to a sticker; a
// customer taps their phone on it to read the link. Phone-to-phone NFC would
// need the phone to act as a card, so the sticker carries the request instead.

export async function nfcAvailable(): Promise<boolean> {
  try {
    return (await NfcManager.isSupported()) && (await NfcManager.isEnabled())
  } catch {
    return false
  }
}

async function withNdef<T>(work: () => Promise<T>): Promise<T> {
  await NfcManager.start()
  try {
    await NfcManager.requestTechnology(NfcTech.Ndef)
    return await work()
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => undefined)
  }
}

export function writeTag(url: string): Promise<void> {
  return withNdef(async () => {
    const bytes = Ndef.encodeMessage([Ndef.uriRecord(url)])
    if (!bytes) throw new Error('This link is too long for an NFC tag.')
    await NfcManager.ndefHandler.writeNdefMessage(bytes)
  })
}

export function readTag(): Promise<string> {
  return withNdef(async () => {
    const tag = await NfcManager.getTag()
    const record = tag?.ndefMessage?.[0]
    if (!record) throw new Error('This tag is empty.')
    return Ndef.uri.decodePayload(new Uint8Array(record.payload))
  })
}

export const cancelNfc = () => NfcManager.cancelTechnologyRequest().catch(() => undefined)
