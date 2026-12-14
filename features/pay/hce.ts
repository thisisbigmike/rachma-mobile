import { HCESession, NFCTagType4, NFCTagType4NDEFContentType } from 'react-native-hce'

// Phone-to-phone and phone-to-POS: while a charge is on screen, the merchant's
// phone acts as an NFC tag holding the payment request. Any NFC reader (another
// phone running Rachma, a POS terminal, a reader app) reads it with a tap.

let session: HCESession | null = null

export async function startTapToPay(url: string, onRead?: () => void): Promise<() => void> {
  session = await HCESession.getInstance()
  session.setApplication(new NFCTagType4({ type: NFCTagType4NDEFContentType.URL, content: url, writable: false }))
  await session.setEnabled(true)
  const off = onRead ? session.on(HCESession.Events.HCE_STATE_READ, onRead) : () => undefined
  return () => {
    off()
    void stopTapToPay()
  }
}

export async function stopTapToPay(): Promise<void> {
  await session?.setEnabled(false).catch(() => undefined)
}
