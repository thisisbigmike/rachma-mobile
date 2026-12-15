import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { NetworkProvider } from '@/features/network/network-provider'
import { SeekerWalletProvider } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { JournalProvider } from '@/features/journal/journal-provider'
import { WatchBridge } from '@/features/live/watch-bridge'
import { AppLock } from '@/features/lock/app-lock'
import { SessionProvider } from '@/features/session/session-provider'
import { SettingsProvider } from '@/features/settings/settings-provider'

const queryClient = new QueryClient()
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider
        networks={AppConfig.networks}
        render={({ selectedNetwork }) => (
          <SeekerWalletProvider cluster={selectedNetwork} identity={AppConfig.identity}>
            <SessionProvider>
              <SettingsProvider>
                <JournalProvider>
                  <WatchBridge />
                  <AppLock>{children}</AppLock>
                </JournalProvider>
              </SettingsProvider>
            </SessionProvider>
          </SeekerWalletProvider>
        )}
      />
    </QueryClientProvider>
  )
}
