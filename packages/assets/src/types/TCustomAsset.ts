import type { TAssetInfo, TChainAssetsInfo } from './TAssetInfo'

export type TCustomAssetInfo = TAssetInfo & {
  forceOverride?: boolean
}

export type TCustomAssetsMap<TChainKey extends string = string> = Partial<
  Record<TChainKey, TCustomAssetInfo[]>
>
export type TCustomAssetsMapNormalized<TChainKey extends string = string> = Partial<
  Record<TChainKey, TAssetInfo[]>
>

export type TCustomCtx = {
  customAssets?: TCustomAssetsMapNormalized
  customChainAssets?: Record<string, TChainAssetsInfo>
}
