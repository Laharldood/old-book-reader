// foliate metadata values may be a string, a language map, a contributor {name}, or an array of those.
export const metaText = v => {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map(metaText).filter(Boolean).join(', ')
  if ('name' in v) return metaText(v.name)
  return v.en ?? Object.values(v)[0] ?? ''
}
