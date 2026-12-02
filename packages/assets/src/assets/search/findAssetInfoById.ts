import { DuplicateAssetIdError } from '../../errors'
import type { TAssetInfo, TCurrency } from '../../types'

export const findAssetInfoById = (assets: TAssetInfo[], assetId: TCurrency) => {
  const id = assetId.toString()
  const normalizedSearchId = id.startsWith('0x') ? id.toLowerCase() : id

  const matches = assets.filter(a => {
    if (a.assetId === undefined || a.assetId === null) return false
    const currentId = a.assetId.toString()
    const normalizedCurrentId = currentId.startsWith('0x') ? currentId.toLowerCase() : currentId
    return normalizedCurrentId === normalizedSearchId
  })

  if (matches.length > 1) {
    throw new DuplicateAssetIdError(id)
  }

  return matches[0]
}
