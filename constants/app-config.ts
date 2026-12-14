import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'
import { BRAND } from '@/constants/brand'

// The app's API. It holds the CoinGecko and Helius keys, so none ship in
// the app. Set EXPO_PUBLIC_API_URL to point a development build at a local server.
const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? 'https://taxbook-ng.vercel.app').replace(/\/$/, '')

export class AppConfig {
  static apiUrl = apiUrl
  // Sign-in messages name the API's host, which is the host the server checks.
  static identity: DappIdentity = { name: BRAND.name, uri: apiUrl }
  static networks: SolanaCluster[] = [createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })]
}
