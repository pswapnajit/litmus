import Clipboard from '@react-native-clipboard/clipboard'
import { VersionedTransaction } from '@solana/web3.js'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Buffer } from 'buffer'
import * as Haptics from 'expo-haptics'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Avatar } from '@/components/avatar'
import { CgAttribution } from '@/components/cg-attribution'
import { colors, levelColor, levelGlyph, verdictColor } from '@/constants/theme'
import { remember } from '@/features/litmus/use-recent'
import type { Check, Quote, Report } from '@/types/litmus'
import { api } from '@/utils/api'
import { short } from '@/utils/find-address'
import { amount, pct, usd } from '@/utils/format'
import { formatError } from '@/utils/format-error'

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const report = useQuery({ queryKey: ['report', mint], queryFn: () => api.report(mint), staleTime: 60_000, retry: 1 })

  useEffect(() => {
    if (!report.data) return
    remember(report.data)
    const level = report.data.verdict.level
    Haptics.notificationAsync(
      level === 'high' ? Haptics.NotificationFeedbackType.Error : level === 'caution' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success,
    )
  }, [report.data])

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.topBar}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} style={s.back}>
          <Text style={s.backText}>‹ Back</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/scan')} hitSlop={12}>
          <Text style={s.scanAgain}>Scan another</Text>
        </Pressable>
      </View>
      {report.isLoading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={s.dim}>Checking {short(mint ?? '', 6)} with CoinGecko…</Text>
        </View>
      ) : report.error ? (
        <View style={s.center}>
          <Text style={s.errTitle}>Couldn&apos;t check this one</Text>
          <Text style={s.dim}>{(report.error as Error).message}</Text>
          <Pressable style={s.secondary} onPress={() => report.refetch()}>
            <Text style={s.secondaryText}>Try again</Text>
          </Pressable>
        </View>
      ) : report.data ? (
        <ReportView r={report.data} />
      ) : null}
    </SafeAreaView>
  )
}

function ReportView({ r }: { r: Report }) {
  const t = r.token
  const v = r.verdict
  const cgUrl = t.coingeckoId ? `https://www.coingecko.com/en/coins/${t.coingeckoId}` : `https://www.geckoterminal.com/solana/tokens/${t.address}`
  const [copied, setCopied] = useState(false)
  return (
    <ScrollView contentContainerStyle={s.body}>
      <View style={s.tokenRow}>
        <Avatar uri={t.image} label={t.symbol} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>
            {t.name}
          </Text>
          <Pressable
            onPress={() => {
              Clipboard.setString(t.address)
              setCopied(true)
            }}
          >
            <Text style={s.dim}>
              {t.symbol} · {short(t.address, 5)} {copied ? '· copied' : '⧉'}
            </Text>
          </Pressable>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.price}>{usd(t.priceUsd)}</Text>
          {r.pool?.change24h != null ? <Text style={{ color: r.pool.change24h >= 0 ? colors.clear : colors.high, fontSize: 13 }}>{pct(r.pool.change24h)} 24h</Text> : null}
        </View>
      </View>

      {r.resolvedFrom ? (
        <Text style={s.note}>
          You scanned a pool ({r.resolvedFrom.name ?? short(r.resolvedFrom.pool)}). This is its token.
        </Text>
      ) : null}

      <View style={[s.verdict, { borderColor: verdictColor[v.level], backgroundColor: `${verdictColor[v.level]}1A` }]}>
        <Text style={[s.verdictTitle, { color: verdictColor[v.level] }]}>{v.title}</Text>
        <Text style={s.verdictText}>{v.summary}</Text>
        {r.copyOf ? (
          <Pressable style={[s.primary, { marginTop: 8 }]} onPress={() => router.replace({ pathname: '/token/[mint]', params: { mint: r.copyOf!.address } })}>
            <Text style={s.primaryText}>Check the real {r.copyOf.symbol} →</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={s.stats}>
        <Stat label="Liquidity" value={usd(t.liquidityUsd)} />
        <Stat label="Market cap" value={usd(t.marketCapUsd ?? t.fdvUsd)} />
        <Stat label="24h volume" value={usd(t.volume24hUsd)} />
        <Stat label="Holders" value={t.holders != null ? t.holders.toLocaleString('en-US') : '–'} />
      </View>

      <View style={s.card}>
        {r.checks.map((c) => (
          <CheckRow key={c.id} c={c} />
        ))}
        <View style={{ padding: 12 }}>
          <CgAttribution url={cgUrl} suffix={`checked ${new Date(r.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`} />
        </View>
      </View>

      <BuyPanel r={r} />
    </ScrollView>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  )
}

function CheckRow({ c }: { c: Check }) {
  const [open, setOpen] = useState(false)
  return (
    <Pressable style={s.check} onPress={() => setOpen(!open)}>
      <View style={[s.glyph, { backgroundColor: levelColor[c.level] }]}>
        <Text style={s.glyphText}>{levelGlyph[c.level]}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.checkTitle}>{c.title}</Text>
        <Text style={s.checkSays}>{c.says}</Text>
        {open ? (
          <Text style={s.source}>
            CoinGecko field {c.source} = {c.value === null ? 'none' : String(c.value)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  )
}

const AMOUNTS = [0.01, 0.05, 0.1, 0.25]
const LIMITS = [1, 3, 5]

function BuyPanel({ r }: { r: Report }) {
  const { account, connect, signAndSendTransactions, connection } = useMobileWallet()
  const [sol, setSol] = useState(0.05)
  const [custom, setCustom] = useState('')
  const [max, setMax] = useState(3)
  const [ack, setAck] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sig, setSig] = useState<string | null>(null)
  const risky = r.verdict.level === 'high'
  const amountSol = custom ? Number(custom.replace(',', '.')) : sol

  async function getQuote() {
    setError(null)
    setSig(null)
    setQuote(null)
    if (!(amountSol > 0)) return setError('Enter an amount of SOL')
    setBusy('Asking Jupiter for the best route…')
    try {
      const q = await api.quote(r.token.address, amountSol, max)
      setQuote(q)
      Haptics.notificationAsync(q.ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)
    } catch (e) {
      setError(formatError(e))
    } finally {
      setBusy(null)
    }
  }

  async function buy() {
    if (!quote?.ok) return
    setError(null)
    try {
      let wallet = account?.address.toString()
      if (!wallet) {
        setBusy('Opening your wallet…')
        wallet = (await connect()).address.toString()
      }
      setBusy('Re-checking the price and simulating the swap…')
      const built = await api.swap(quote.quote, wallet, max)
      if (!built.simulation.ok) throw new Error(`The swap failed in simulation: ${built.simulation.error ?? 'unknown error'}. Nothing was sent.`)
      const tx = VersionedTransaction.deserialize(new Uint8Array(Buffer.from(built.transaction, 'base64')))
      const { context } = await connection.getLatestBlockhashAndContext()
      setBusy('Approve the swap in your wallet…')
      const signature = (await signAndSendTransactions(tx, context.slot)) as unknown as string
      setBusy('Waiting for Solana to confirm…')
      await confirm(connection, signature)
      setSig(signature)
      setQuote(null)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (e) {
      setError(formatError(e))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } finally {
      setBusy(null)
    }
  }

  return (
    <View style={[s.card, { padding: 16, gap: 14 }]}>
      <View>
        <Text style={s.buyTitle}>Buy {r.token.symbol} with a price guard</Text>
        <Text style={s.dim}>Litmus values both sides of the trade at CoinGecko&apos;s price and refuses a route that pays you less than your limit.</Text>
      </View>

      <View style={s.chips}>
        {AMOUNTS.map((a) => (
          <Chip key={a} on={!custom && sol === a} label={`${a} SOL`} onPress={() => (setSol(a), setCustom(''), setQuote(null))} />
        ))}
        <TextInput
          value={custom}
          onChangeText={(x) => (setCustom(x), setQuote(null))}
          placeholder="Other"
          placeholderTextColor={colors.faint}
          keyboardType="decimal-pad"
          style={[s.chip, s.chipInput, custom ? s.chipOn : null]}
        />
      </View>
      <View style={s.limitRow}>
        <Text style={s.dim}>Max gap vs CoinGecko</Text>
        <View style={s.chips}>
          {LIMITS.map((l) => (
            <Chip key={l} on={max === l} label={`${l}%`} onPress={() => (setMax(l), setQuote(null))} />
          ))}
        </View>
      </View>

      {risky ? (
        <View style={s.ack}>
          <Text style={[s.dim, { flex: 1, color: colors.high }]}>This token has red flags. I understand I may lose what I put in.</Text>
          <Switch value={ack} onValueChange={setAck} trackColor={{ true: colors.high }} />
        </View>
      ) : null}

      {quote ? <QuoteCard q={quote} symbol={r.token.symbol} /> : null}

      {busy ? (
        <View style={s.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={s.dim}>{busy}</Text>
        </View>
      ) : quote?.ok ? (
        <Pressable style={s.primary} onPress={buy}>
          <Text style={s.primaryText}>{account ? 'Buy with wallet' : 'Connect wallet and buy'}</Text>
        </Pressable>
      ) : (
        <Pressable style={[s.primary, risky && !ack && s.disabled]} disabled={risky && !ack} onPress={getQuote}>
          <Text style={s.primaryText}>{quote ? 'Quote again' : 'Get a guarded quote'}</Text>
        </Pressable>
      )}

      {error ? <Text style={s.error}>{error}</Text> : null}
      {sig ? (
        <Pressable style={s.success} onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${sig}`)}>
          <Text style={s.successTitle}>Bought. The guard held.</Text>
          <Text style={s.dim}>{short(sig, 8)} · view on Solscan →</Text>
        </Pressable>
      ) : null}
      <Text style={s.fine}>Routes by Jupiter. Prices from CoinGecko. You sign every trade in your own wallet.</Text>
    </View>
  )
}

function QuoteCard({ q, symbol }: { q: Quote; symbol: string }) {
  const color = q.ok ? colors.clear : colors.high
  return (
    <View style={[s.quote, { borderColor: color }]}>
      <Row k="You pay" v={`${q.sol} SOL · ${usd(q.inUsd)}`} />
      <Row k="You get about" v={`${amount(q.outTokens)} ${symbol} · ${usd(q.outUsd)}`} />
      <Row k="Gap vs CoinGecko" v={`${pct(-q.deviationPct)} (limit −${q.maxDeviationPct}%)`} color={color} />
      {q.ok ? <Row k="Onchain minimum" v={`${amount(q.minOutTokens)} ${symbol} · ${usd(q.minOutUsd)}`} /> : null}
      <Row k="Route" v={q.route.join(' → ') || 'Jupiter'} />
      <Text style={[s.quoteReason, { color }]}>{q.ok ? `Guard passed. You get at least ${amount(q.minOutTokens)} ${symbol}, or the trade fails onchain.` : q.reason}</Text>
    </View>
  )
}

function Row({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <View style={s.qrow}>
      <Text style={s.qk}>{k}</Text>
      <Text style={[s.qv, color ? { color } : null]}>{v}</Text>
    </View>
  )
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable style={[s.chip, on && s.chipOn]} onPress={onPress}>
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  )
}

// Polls instead of subscribing: the app's RPC goes through the Litmus API, which has no websocket.
async function confirm(connection: ReturnType<typeof useMobileWallet>['connection'], signature: string) {
  for (let i = 0; i < 45; i++) {
    const { value } = await connection.getSignatureStatuses([signature])
    const st = value[0]
    if (st?.err) throw new Error(`The swap failed onchain: ${JSON.stringify(st.err)}`)
    if (st?.confirmationStatus === 'confirmed' || st?.confirmationStatus === 'finalized') return
    await new Promise((res) => setTimeout(res, 1500))
  }
  throw new Error('Not confirmed yet. Check your wallet for the result.')
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 8 },
  back: { paddingVertical: 4 },
  backText: { color: colors.text, fontSize: 17, fontWeight: '600' },
  scanAgain: { color: colors.accent, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  errTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  body: { padding: 20, paddingTop: 8, gap: 14, paddingBottom: 60 },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: colors.text, fontSize: 22, fontWeight: '800' },
  price: { color: colors.text, fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dim: { color: colors.dim, fontSize: 13, lineHeight: 18 },
  note: { color: colors.caution, fontSize: 13 },
  verdict: { borderWidth: 1.5, borderRadius: 20, padding: 18, gap: 6 },
  verdictTitle: { fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  verdictText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: colors.line },
  statValue: { color: colors.text, fontWeight: '700', fontSize: 14, fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.faint, fontSize: 11, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  check: { flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  glyph: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  glyphText: { color: '#0B0D10', fontWeight: '900', fontSize: 13 },
  checkTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  checkSays: { color: colors.dim, fontSize: 13, lineHeight: 18 },
  source: { color: '#8DC63F', fontSize: 12, marginTop: 4, fontFamily: 'monospace' },
  buyTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 4 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.bg },
  chipOn: { borderColor: colors.accent, backgroundColor: '#0F2A1F' },
  chipText: { color: colors.dim, fontWeight: '700', fontSize: 13 },
  chipTextOn: { color: colors.accent },
  chipInput: { color: colors.text, minWidth: 72, fontSize: 13, fontWeight: '700', paddingVertical: 7 },
  limitRow: { gap: 8 },
  ack: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#2A1414', borderRadius: 12, padding: 12 },
  quote: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8, backgroundColor: colors.bg },
  qrow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  qk: { color: colors.dim, fontSize: 13 },
  qv: { color: colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  quoteReason: { fontSize: 13, fontWeight: '600', marginTop: 4, lineHeight: 18 },
  primary: { backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  primaryText: { color: colors.accentInk, fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.35 },
  secondary: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  secondaryText: { color: colors.text, fontWeight: '700' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 14 },
  error: { color: colors.high, fontSize: 13, lineHeight: 18 },
  success: { backgroundColor: '#0F2A1F', borderRadius: 14, padding: 14, gap: 4 },
  successTitle: { color: colors.clear, fontWeight: '800', fontSize: 16 },
  fine: { color: colors.faint, fontSize: 11, textAlign: 'center' },
})
