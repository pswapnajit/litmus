import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Buffer } from 'buffer'
import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { API_URL } from '@/constants/app-config'
import { colors } from '@/constants/theme'
import { api } from '@/utils/api'
import { short } from '@/utils/find-address'
import { formatError } from '@/utils/format-error'

// Must match the statement the Litmus API checks.
const STATEMENT = 'Sign in to Litmus. This costs nothing and moves no funds.'
const VERIFIED_KEY = 'litmus.verified.v1'

type Verified = { address: string; seeker: boolean }

function useVerified() {
  return useQuery({
    queryKey: ['verified'],
    queryFn: async (): Promise<Verified | null> => JSON.parse((await AsyncStorage.getItem(VERIFIED_KEY)) ?? 'null'),
    staleTime: Infinity,
  })
}

export function useSeeker(address?: string) {
  return useQuery({
    queryKey: ['seeker', address],
    queryFn: () => api.seeker(address!),
    enabled: !!address,
    staleTime: 10 * 60_000,
  })
}

// Connect with Sign In With Solana: one wallet prompt connects and signs a free message,
// and the Litmus API checks the signature before it grants the Seeker badge.
export function useSignIn() {
  const { signIn, connect } = useMobileWallet()
  const qc = useQueryClient()
  return async () => {
    const host = new URL(API_URL).host
    let result
    try {
      result = await signIn({
        domain: host,
        uri: API_URL,
        statement: STATEMENT,
        version: '1',
        chainId: 'mainnet',
        nonce: Math.random().toString(36).slice(2, 12),
        issuedAt: new Date().toISOString(),
      })
    } catch (e) {
      // A wallet without Sign In With Solana still connects; it just stays unverified.
      if (/not supported|sign in result/i.test(String((e as Error)?.message))) {
        await connect()
        return null
      }
      throw e
    }
    const address = result.account.address.toString()
    const v = await api.verify(
      address,
      Buffer.from(result.signedMessage).toString('base64'),
      Buffer.from(result.signature).toString('base64'),
    )
    const saved: Verified = { address, seeker: v.seeker }
    await AsyncStorage.setItem(VERIFIED_KEY, JSON.stringify(saved))
    qc.setQueryData(['verified'], saved)
    return saved
  }
}

export function WalletChip() {
  const { account, disconnect } = useMobileWallet()
  const address = account?.address.toString()
  const verified = useVerified().data
  const isVerified = !!address && verified?.address === address
  const signIn = useSignIn()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)

  const run = () => {
    setBusy(true)
    signIn()
      .then((v) => {
        if (v) Alert.alert('Signed in', `Your wallet signed the Litmus message and the signature checks out.${v.seeker ? '\n\nSeeker Genesis Token found: SEEKER badge on.' : ''}`)
      })
      .catch((e) => Alert.alert('Could not sign in', formatError(e)))
      .finally(() => setBusy(false))
  }

  if (!address) {
    return (
      <Pressable style={({ pressed }) => [s.chip, s.connect, pressed && { opacity: 0.7 }]} onPress={run} disabled={busy}>
        {busy ? <ActivityIndicator color={colors.accentInk} size="small" /> : <Text style={s.connectText}>Connect wallet</Text>}
      </Pressable>
    )
  }
  return (
    <Pressable
      style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
      onPress={() =>
        Alert.alert('Wallet', `${address}\n\n${isVerified ? 'Signed in: ownership proven by signature.' : 'Connected, not signed in yet.'}`, [
          ...(isVerified ? [] : [{ text: 'Sign in', onPress: run }]),
          {
            text: 'Disconnect',
            style: 'destructive' as const,
            onPress: async () => {
              await AsyncStorage.removeItem(VERIFIED_KEY)
              qc.setQueryData(['verified'], null)
              await disconnect()
            },
          },
          { text: 'OK' },
        ])
      }
    >
      {busy ? <ActivityIndicator color={colors.accent} size="small" /> : <View style={[s.dot, !isVerified && { backgroundColor: colors.caution }]} />}
      <Text style={s.text}>{short(address)}</Text>
      {isVerified ? <Text style={s.check}>✓</Text> : null}
      {isVerified && verified?.seeker ? <Text style={s.seeker}>SEEKER</Text> : null}
    </Pressable>
  )
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, minHeight: 36 },
  connect: { backgroundColor: colors.accent, borderColor: colors.accent },
  connectText: { color: colors.accentInk, fontWeight: '700', fontSize: 13 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  text: { color: colors.text, fontWeight: '600', fontSize: 13 },
  check: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  seeker: { color: colors.accentInk, backgroundColor: colors.accent, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
})
