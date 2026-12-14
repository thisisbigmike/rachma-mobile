import * as SecureStore from 'expo-secure-store'
import { fromUint8Array } from 'js-base64'
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { BRAND } from '@/constants/brand'

// The signed-in wallet. Signing in asks the wallet to sign a Sign-in with Solana
// message with a nonce from the API; the API checks it and returns a session
// token that only unlocks this wallet's own history.

export type Session = { address: string; token: string }

type SessionContextValue = {
  session: Session | null
  // False until the stored session has been read.
  ready: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
}

const KEY = 'session'

// The stored session, for code that runs outside React (the background watcher and the widget).
export async function storedSession(): Promise<Session | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}
const SessionContext = createContext<SessionContextValue>({} as SessionContextValue)

export function useSession() {
  return useContext(SessionContext)
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(AppConfig.apiUrl + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers as Record<string, string>) },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(body?.error ?? `The server returned ${res.status}.`, res.status)
  return body as T
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export function SessionProvider({ children }: PropsWithChildren) {
  const wallet = useSeekerWallet()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((raw) => setSession(raw ? (JSON.parse(raw) as Session) : null))
      .catch(() => setSession(null))
      .finally(() => setReady(true))
  }, [])

  const signIn = useCallback(async () => {
    const { nonce, issuedAt } = await api<{ nonce: string; issuedAt: string }>('/auth/nonce', { method: 'POST' })
    const result = await wallet.signIn({
      chainId: wallet.chain,
      issuedAt,
      nonce,
      statement: `Sign in to ${BRAND.name} to read your wallet history. This costs nothing and moves no funds.`,
      uri: AppConfig.identity.uri,
    })
    const next = await api<{ address: string; token: string }>('/auth/verify', {
      body: JSON.stringify({
        address: result.address,
        signature: fromUint8Array(result.signature),
        signedMessage: fromUint8Array(result.signedMessage),
      }),
      method: 'POST',
    })
    await SecureStore.setItemAsync(KEY, JSON.stringify(next))
    setSession(next)
  }, [wallet])

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(KEY)
    setSession(null)
    await wallet.disconnect().catch(() => undefined)
  }, [wallet])

  const value = useMemo(() => ({ ready, session, signIn, signOut }), [ready, session, signIn, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
