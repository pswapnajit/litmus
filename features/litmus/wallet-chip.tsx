import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '@/constants/theme'
import { api } from '@/utils/api'
import { short } from '@/utils/find-address'
import { formatError } from '@/utils/format-error'

export function useSeeker(address?: string) {
  return useQuery({
    queryKey: ['seeker', address],
    queryFn: () => api.seeker(address!),
    enabled: !!address,
    staleTime: 10 * 60_000,
  })
}

export function WalletChip() {
  const { account, connect, disconnect } = useMobileWallet()
  const address = account?.address.toString()
  const seeker = useSeeker(address)

  if (!address) {
    return (
      <Pressable
        style={({ pressed }) => [s.chip, s.connect, pressed && { opacity: 0.7 }]}
        onPress={() => connect().catch((e) => Alert.alert('Could not connect', formatError(e)))}
      >
        <Text style={s.connectText}>Connect wallet</Text>
      </Pressable>
    )
  }
  return (
    <Pressable
      style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
      onLongPress={() => disconnect()}
      onPress={() => Alert.alert('Wallet', `${address}\n\nLong-press the chip to disconnect.`)}
    >
      <View style={s.dot} />
      <Text style={s.text}>{short(address)}</Text>
      {seeker.data?.seeker ? <Text style={s.seeker}>SEEKER</Text> : null}
    </Pressable>
  )
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  connect: { backgroundColor: colors.accent, borderColor: colors.accent },
  connectText: { color: colors.accentInk, fontWeight: '700', fontSize: 13 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  text: { color: colors.text, fontWeight: '600', fontSize: 13 },
  seeker: { color: colors.accentInk, backgroundColor: colors.accent, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
})
