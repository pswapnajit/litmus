import AsyncStorage from '@react-native-async-storage/async-storage'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import type { Report } from '@/types/litmus'

const KEY = 'litmus.recent.v1'

export interface Recent {
  address: string
  name: string
  symbol: string
  image: string | null
  level: Report['verdict']['level']
  at: number
}

export async function remember(r: Report) {
  const list: Recent[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]')
  const item: Recent = { address: r.token.address, name: r.token.name, symbol: r.token.symbol, image: r.token.image, level: r.verdict.level, at: Date.now() }
  const next = [item, ...list.filter((x) => x.address !== item.address)].slice(0, 12)
  await AsyncStorage.setItem(KEY, JSON.stringify(next))
}

export function useRecent() {
  const [items, setItems] = useState<Recent[]>([])
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(KEY).then((v) => setItems(JSON.parse(v ?? '[]')))
    }, []),
  )
  return items
}
