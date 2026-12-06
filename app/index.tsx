import Clipboard from '@react-native-clipboard/clipboard'
import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Avatar } from '@/components/avatar'
import { CgAttribution } from '@/components/cg-attribution'
import { colors, verdictColor } from '@/constants/theme'
import { useRecent } from '@/features/litmus/use-recent'
import { WalletChip } from '@/features/litmus/wallet-chip'
import { api } from '@/utils/api'
import { findAddress, short } from '@/utils/find-address'
import { usd } from '@/utils/format'

const TRY = [
  { label: 'BONK', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'SKR', address: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3' },
  { label: 'a fake SKR', address: '2Q1vCwW9hN2bcC8a8d4qhZgMyegMgZHPm2E6ivQpeyo2' },
]

const open = (address: string) => router.push({ pathname: '/token/[mint]', params: { mint: address } })

export default function Home() {
  const [text, setText] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const recent = useRecent()
  const q = text.trim()
  const typed = findAddress(q)
  const search = useQuery({
    queryKey: ['search', q],
    queryFn: () => api.search(q),
    enabled: !typed && q.length >= 2,
    staleTime: 60_000,
  })

  // A copied address is offered as one tap: the usual way a token reaches you on a phone.
  useFocusEffect(
    useCallback(() => {
      Clipboard.getString()
        .then((v) => setCopied(findAddress(v ?? '')))
        .catch(() => setCopied(null))
    }, []),
  )

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={s.header}>
          <View>
            <Text style={s.logo}>Litmus</Text>
            <Text style={s.tag}>Scan before you buy</Text>
          </View>
          <WalletChip />
        </View>

        <Pressable style={({ pressed }) => [s.scan, pressed && { transform: [{ scale: 0.98 }] }]} onPress={() => router.push('/scan')}>
          <View style={s.frame}>
            <View style={[s.corner, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 }]} />
            <View style={[s.corner, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 }]} />
            <View style={[s.corner, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 }]} />
            <View style={[s.corner, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 }]} />
          </View>
          <Text style={s.scanTitle}>Scan a token QR</Text>
          <Text style={s.scanSub}>Solana Pay, DEX Screener, Jupiter, a poster, a friend&apos;s screen</Text>
        </Pressable>

        {copied && copied !== dismissed ? (
          <Pressable style={s.copied} onPress={() => open(copied)}>
            <View style={{ flex: 1 }}>
              <Text style={s.copiedLabel}>You copied an address</Text>
              <Text style={s.copiedAddr}>{short(copied, 6)}</Text>
            </View>
            <Text style={s.copiedGo}>Check it →</Text>
            <Pressable hitSlop={10} onPress={() => setDismissed(copied)}>
              <Text style={s.x}>✕</Text>
            </Pressable>
          </Pressable>
        ) : null}

        <View style={s.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Paste an address or search a name"
            placeholderTextColor={colors.faint}
            style={s.input}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => typed && open(typed)}
          />
          {typed ? (
            <Pressable
              style={s.go}
              onPress={() => {
                Keyboard.dismiss()
                open(typed)
              }}
            >
              <Text style={s.goText}>Check</Text>
            </Pressable>
          ) : null}
        </View>

        {!typed && q.length >= 2 ? (
          <View style={s.list}>
            {search.isLoading ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : null}
            {search.error ? <Text style={s.err}>{(search.error as Error).message}</Text> : null}
            {search.data?.results.map((r) => (
              <Pressable key={r.address} style={s.row} onPress={() => open(r.address)}>
                <Avatar uri={r.image} label={r.symbol} />
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>
                    {r.symbol} <Text style={s.rowDim}>{r.name}</Text>
                  </Text>
                  <Text style={s.rowDim}>
                    {short(r.address)} · pool liquidity {usd(r.liquidityUsd)}
                  </Text>
                </View>
              </Pressable>
            ))}
            {search.data && !search.data.results.length ? <Text style={s.err}>No Solana tokens found.</Text> : null}
            {search.data?.results.length ? <Text style={s.hint}>Same name, different address? Check each one: copycats are common.</Text> : null}
          </View>
        ) : null}

        <View style={s.tryRow}>
          <Text style={s.tryLabel}>Try</Text>
          {TRY.map((t) => (
            <Pressable key={t.address} style={s.tryChip} onPress={() => open(t.address)}>
              <Text style={s.tryText}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {recent.length ? (
          <View style={{ gap: 8 }}>
            <Text style={s.section}>Recent checks</Text>
            <View style={s.list}>
              {recent.map((r) => (
                <Pressable key={r.address} style={s.row} onPress={() => open(r.address)}>
                  <Avatar uri={r.image} label={r.symbol} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{r.symbol}</Text>
                    <Text style={s.rowDim}>{short(r.address)}</Text>
                  </View>
                  <View style={[s.pill, { backgroundColor: verdictColor[r.level] }]}>
                    <Text style={s.pillText}>{r.level === 'high' ? 'High risk' : r.level === 'caution' ? 'Careful' : 'No red flags'}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ marginTop: 8 }}>
          <CgAttribution suffix="routes by Jupiter" />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 16, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  tag: { color: colors.dim, fontSize: 14 },
  scan: { backgroundColor: colors.accent, borderRadius: 24, padding: 24, alignItems: 'center', gap: 8 },
  frame: { width: 84, height: 84, marginBottom: 8 },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: colors.accentInk, borderRadius: 4 },
  scanTitle: { color: colors.accentInk, fontSize: 22, fontWeight: '800' },
  scanSub: { color: '#0B3A26', fontSize: 13, textAlign: 'center' },
  copied: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.cardHi, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.accent },
  copiedLabel: { color: colors.dim, fontSize: 12 },
  copiedAddr: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  copiedGo: { color: colors.accent, fontWeight: '700' },
  x: { color: colors.faint, fontSize: 14, paddingLeft: 4 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: colors.card, color: colors.text, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, borderWidth: 1, borderColor: colors.line },
  go: { backgroundColor: colors.accent, borderRadius: 14, paddingHorizontal: 18, justifyContent: 'center' },
  goText: { color: colors.accentInk, fontWeight: '800' },
  list: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  rowDim: { color: colors.dim, fontWeight: '400', fontSize: 12 },
  err: { color: colors.dim, padding: 14 },
  hint: { color: colors.caution, fontSize: 12, padding: 12 },
  tryRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  tryLabel: { color: colors.faint, fontSize: 13 },
  tryChip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  tryText: { color: colors.dim, fontSize: 13, fontWeight: '600' },
  section: { color: colors.dim, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: '#0B0D10', fontSize: 11, fontWeight: '800' },
})
