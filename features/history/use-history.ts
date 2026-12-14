import { useQuery } from '@tanstack/react-query'
import type { History } from '@/features/history/history-types'
import { api, ApiError, useSession } from '@/features/session/session-provider'

// The signed-in wallet's priced history. Reading and pricing a busy wallet can
// take up to a minute, so it is kept for the whole app session.
export function useHistory() {
  const { session, signOut } = useSession()
  return useQuery({
    enabled: !!session,
    queryKey: ['history', session?.address],
    queryFn: async () => {
      try {
        return await api<History>('/history', { headers: { authorization: `Bearer ${session!.token}` } })
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await signOut()
        throw e
      }
    },
    retry: 1,
    staleTime: Infinity,
  })
}
