import { Image } from 'expo-image'
import React from 'react'
import { Text, View } from 'react-native'
import { colors } from '@/constants/theme'

export function Avatar({ uri, label, size = 36 }: { uri: string | null; label: string; size?: number }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.cardHi }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.dim, fontWeight: '700' }}>{label.slice(0, 1).toUpperCase()}</Text>
    </View>
  )
}
