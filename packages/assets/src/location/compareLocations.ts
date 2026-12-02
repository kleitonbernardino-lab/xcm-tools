import type { TAssetInfo } from '../types'

const sanitizeLocation = (location: string): string => location.replace(/"(\d+),(\d+)"/g, '"$1$2"')

export const compareLocations = (input: string, asset: TAssetInfo): boolean => {
  const sanitizedInput = sanitizeLocation(input)
  const assetMLStr = JSON.stringify(asset.location)

  const sanitizedAssetMLStr = sanitizeLocation(assetMLStr)

  const lowerInput = input.toLowerCase()
  const lowerSanitizedInput = sanitizedInput.toLowerCase()
  const lowerAssetMLStr = assetMLStr.toLowerCase()
  const lowerSanitizedAssetMLStr = sanitizedAssetMLStr.toLowerCase()

  return (
    // Compare sanitized input with sanitized asset values
    lowerSanitizedInput === lowerSanitizedAssetMLStr ||
    // Compare original input with sanitized asset values
    lowerInput === lowerSanitizedAssetMLStr ||
    // Compare original input with original asset values
    lowerInput === lowerAssetMLStr ||
    // Compare sanitized input with original asset values
    lowerSanitizedInput === lowerAssetMLStr
  )
}
