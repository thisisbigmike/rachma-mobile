import { useQuery } from '@tanstack/react-query'
import type { Holdings } from '@/features/live/live-types'
import { api, ApiError, useSession } from '@/features/session/session-provider'

// What the wallet holds now, refreshed every minute while the app is open.
export function useHoldings() {
  const { session, signOut } = useSession()
  return useQuery({
    enabled: !!session,
    queryKey: ['holdings', session?.address],
    queryFn: async () => {
      try {
        return await api<Holdings>('/holdings', { headers: { authorization: `Bearer ${session!.token}` } })
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await signOut()
        throw e
      }
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
}
