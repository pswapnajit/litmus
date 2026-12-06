import * as WebBrowser from 'expo-web-browser'
import { Pressable, StyleSheet, Text } from 'react-native'
import { colors } from '@/constants/theme'

/** CoinGecko attribution, shown wherever its data is. */
export function CgAttribution({ url = 'https://www.coingecko.com/en/api', suffix }: { url?: string; suffix?: string }) {
  return (
    <Pressable onPress={() => WebBrowser.openBrowserAsync(url)} hitSlop={8}>
      <Text style={s.text}>
        Data from <Text style={s.brand}>CoinGecko</Text>
        {suffix ? ` · ${suffix}` : ''}
      </Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  text: { color: colors.faint, fontSize: 12, textAlign: 'center' },
  brand: { color: '#8DC63F', fontWeight: '700' },
})
