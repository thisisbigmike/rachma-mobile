import { useEffect, useRef } from 'react'
import { AppConfig } from '@/constants/app-config'

// Hears a payment the moment Solana confirms it: a websocket subscription to
// transactions that mention the charge's reference key. Polling stays as the
// fallback; this only makes the "Paid" (and its sound) arrive without waiting.

const wsUrl = (http: string) => http.replace(/^http/, 'ws')

export function usePaymentSignal(reference: string, active: boolean, onSeen: (signature: string) => void) {
  const seen = useRef(onSeen)
  useEffect(() => {
    seen.current = onSeen
  }, [onSeen])

  useEffect(() => {
    if (!active) return
    const url = wsUrl(AppConfig.networks[0]?.url ?? 'https://api.mainnet-beta.solana.com')
    let socket: WebSocket | null = null
    let closed = false
    let retry: ReturnType<typeof setTimeout> | null = null

    const open = () => {
      socket = new WebSocket(url)
      socket.onopen = () => {
        socket?.send(
          JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'logsSubscribe', params: [{ mentions: [reference] }, { commitment: 'confirmed' }] }),
        )
      }
      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { method?: string; params?: { result?: { value?: { signature?: string; err?: unknown } } } }
          const value = msg.params?.result?.value
          if (msg.method === 'logsNotification' && value?.signature && !value.err) seen.current(value.signature)
        } catch {
          // Not ours to read; polling still catches the payment.
        }
      }
      // Public endpoints drop idle sockets; reconnect while the code is up.
      socket.onclose = () => {
        if (!closed) retry = setTimeout(open, 2000)
      }
    }
    open()
    return () => {
      closed = true
      if (retry) clearTimeout(retry)
      socket?.close()
    }
  }, [reference, active])
}
