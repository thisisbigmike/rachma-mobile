import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { loadJournal, saveReason } from '@/features/journal/journal-store'
import type { Journal, Reason } from '@/features/pnl/pnl-engine'
import { useSession } from '@/features/session/session-provider'

// The signed-in wallet's journal, shared by every screen.

type JournalContextValue = { journal: Journal; tag: (signature: string, reason: Reason) => Promise<void> }
const JournalContext = createContext<JournalContextValue>({ journal: {}, tag: async () => undefined })

export function useJournal() {
  return useContext(JournalContext)
}

export function JournalProvider({ children }: PropsWithChildren) {
  const address = useSession().session?.address
  const [journal, setJournal] = useState<Journal>({})

  useEffect(() => {
    let live = true
    if (address) loadJournal(address).then((j) => live && setJournal(j))
    return () => {
      live = false
    }
  }, [address])

  const tag = useCallback(
    async (signature: string, reason: Reason) => {
      if (!address) return
      setJournal(await saveReason(address, signature, reason))
    },
    [address],
  )

  const value = useMemo(() => ({ journal, tag }), [journal, tag])
  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>
}
