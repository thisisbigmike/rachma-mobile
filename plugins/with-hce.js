// Expo config plugin for react-native-hce: lets the phone act as an NFC Type 4
// tag (host card emulation), so a merchant's phone can hand a payment request
// to another phone, a POS terminal or any NFC reader.
const fs = require('fs')
const path = require('path')
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins')

// D2760000850101 is the NFC Forum's NDEF Tag Application.
const AID_LIST = `<host-apdu-service xmlns:android="http://schemas.android.com/apk/res/android"
                   android:description="@string/app_name"
                   android:requireDeviceUnlock="false">
  <aid-group android:category="other" android:description="@string/app_name">
    <aid-filter android:name="D2760000850101" />
  </aid-group>
</host-apdu-service>
`

const withAidList = (config) =>
  withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'aid_list.xml'), AID_LIST)
      return c
    },
  ])

const withCardService = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest
    manifest['uses-feature'] = manifest['uses-feature'] ?? []
    if (!manifest['uses-feature'].some((f) => f.$['android:name'] === 'android.hardware.nfc.hce')) {
      // Not required: phones without card emulation still install the app and use QR.
      manifest['uses-feature'].push({ $: { 'android:name': 'android.hardware.nfc.hce', 'android:required': 'false' } })
    }
    const app = manifest.application[0]
    app.service = app.service ?? []
    if (!app.service.some((s) => s.$['android:name'] === 'com.reactnativehce.services.CardService')) {
      app.service.push({
        $: {
          'android:name': 'com.reactnativehce.services.CardService',
          'android:exported': 'true',
          'android:enabled': 'false',
          'android:permission': 'android.permission.BIND_NFC_SERVICE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.nfc.cardemulation.action.HOST_APDU_SERVICE' } }],
            category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          },
        ],
        'meta-data': [{ $: { 'android:name': 'android.nfc.cardemulation.host_apdu_service', 'android:resource': '@xml/aid_list' } }],
      })
    }
    return c
  })

module.exports = (config) => withCardService(withAidList(config))
