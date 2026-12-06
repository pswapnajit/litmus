export const colors = {
  bg: '#0B0D10',
  card: '#151920',
  cardHi: '#1C222B',
  line: '#262D38',
  text: '#F2F4F7',
  dim: '#98A2B3',
  faint: '#667085',
  accent: '#14F195',
  accentInk: '#04140D',
  high: '#FF5C5C',
  caution: '#F5B83D',
  clear: '#2FD27A',
  unknown: '#8B95A7',
}

export const levelColor = { fail: colors.high, warn: colors.caution, pass: colors.clear, unknown: colors.unknown } as const
export const levelGlyph = { fail: '✕', warn: '!', pass: '✓', unknown: '?' } as const
export const verdictColor = { high: colors.high, caution: colors.caution, clear: colors.clear } as const
