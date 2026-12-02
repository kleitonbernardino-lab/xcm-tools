import type { TAssetInfo } from '../../types'

export const findBestMatches = (
  assets: TAssetInfo[],
  value: string,
  property: 'symbol' | 'alias' = 'symbol'
): TAssetInfo[] => {
  // First, exact match
  const matches = assets.filter(asset => asset[property] === value)
  if (matches.length > 0) {
    return matches
  }

  // Case-insensitive match
  const lowerValue = value.toLowerCase()
  return assets.filter(asset => asset[property]?.toLowerCase() === lowerValue)
}
