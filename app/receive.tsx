import { Feather } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import { Redirect } from 'expo-router'
import { useState } from 'react'
import { ScrollView, Share, Text, useWindowDimensions, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { Appear, haptic } from '@/components/motion'
import { Button } from '@/components/ui'
import { appStyles, colors, fonts, MAX_WIDTH, radius } from '@/constants/app-styles'
import { whileAway } from '@/features/lock/away'
import { useSession } from '@/features/session/session-provider'

// Receive: the wallet's address to copy, share or scan, for crypto sent from
// another wallet or an exchange.
export default function ReceiveScreen() {
  const { width } = useWindowDimensions()
  const { session } = useSession()
  const [copied, setCopied] = useState(false)
  if (!session) return <Redirect href="/" />
  const address = session.address

  async function copy() {
    await Clipboard.setStringAsync(address)
    haptic('success')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <ScrollView style={appStyles.screen} contentContainerStyle={[appStyles.content, { alignItems: 'stretch', gap: 18 }]}>
      <Appear index={0} style={{ alignItems: 'center', gap: 18, paddingTop: 12 }}>
        <View style={{ backgroundColor: colors.text, borderRadius: radius.panel, padding: 20 }}>
          <QRCode value={address} size={Math.min(240, Math.min(width, MAX_WIDTH) - 32 - 40)} color={colors.background} backgroundColor={colors.text} />
        </View>
        <Text style={[appStyles.muted, { textAlign: 'center' }]}>
          Send only Solana tokens (SOL, USDC and other SPL tokens) to this address.
        </Text>
      </Appear>
      <Appear index={1}>
        <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, gap: 6, padding: 16 }}>
          <Text style={appStyles.label}>Your Solana address</Text>
          <Text selectable style={[appStyles.text, appStyles.num, { fontSize: 16, lineHeight: 24 }]}>
            {address}
          </Text>
        </View>
      </Appear>
      <Appear index={2} style={{ gap: 10 }}>
        <Button title={copied ? 'Copied' : 'Copy address'} onPress={copy} />
        <Button title="Share address" variant="secondary" onPress={() => whileAway(() => Share.share({ message: address }))} />
      </Appear>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
        <Feather name="shield" size={14} color={colors.faint} />
        <Text style={[appStyles.muted, { color: colors.faint, fontFamily: fonts.regular }]}>Sharing your address is safe. Never share your seed phrase.</Text>
      </View>
    </ScrollView>
  )
}
