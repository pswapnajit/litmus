import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import React, { useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors } from '@/constants/theme'
import { findAddress } from '@/utils/find-address'

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions()
  const [miss, setMiss] = useState<string | null>(null)
  const done = useRef(false)
  const lastMiss = useRef('')

  if (!permission) return <View style={s.screen} />
  if (!permission.granted) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Text style={s.title}>Litmus needs the camera to read QR codes</Text>
        <Text style={s.sub}>Nothing is recorded or uploaded. Only the address in the code is used.</Text>
        <Pressable style={s.button} onPress={requestPermission}>
          <Text style={s.buttonText}>Allow camera</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} style={{ padding: 16 }}>
          <Text style={s.sub}>Not now</Text>
        </Pressable>
      </SafeAreaView>
    )
  }

  return (
    <View style={s.screen}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return
          const address = findAddress(data ?? '')
          if (address) {
            done.current = true
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
            router.replace({ pathname: '/token/[mint]', params: { mint: address } })
          } else if (data !== lastMiss.current) {
            lastMiss.current = data
            Haptics.selectionAsync()
            setMiss('That code has no Solana address in it.')
          }
        }}
      />
      <SafeAreaView style={s.overlay} pointerEvents="box-none">
        <Pressable onPress={() => router.back()} style={s.close} hitSlop={12}>
          <Text style={s.closeText}>✕</Text>
        </Pressable>
        <View style={s.window}>
          <View style={[s.corner, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5 }]} />
          <View style={[s.corner, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5 }]} />
          <View style={[s.corner, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5 }]} />
          <View style={[s.corner, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5 }]} />
        </View>
        <View style={s.hintBox}>
          <Text style={s.hint}>{miss ?? 'Point at a token QR code'}</Text>
          <Text style={s.hintSub}>Token addresses, Solana Pay requests, DEX Screener, GeckoTerminal and Jupiter links</Text>
        </View>
      </SafeAreaView>
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: colors.bg },
  title: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  sub: { color: colors.dim, fontSize: 14, textAlign: 'center' },
  button: { backgroundColor: colors.accent, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14, marginTop: 12 },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 16 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
  close: { alignSelf: 'flex-start', margin: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#fff', fontSize: 18 },
  window: { width: 250, height: 250 },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: colors.accent, borderRadius: 6 },
  hintBox: { backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 16, padding: 16, margin: 24, gap: 4 },
  hint: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  hintSub: { color: '#C8CDD6', fontSize: 12, textAlign: 'center' },
})
