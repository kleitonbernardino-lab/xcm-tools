import { describe, expect, it } from 'vitest'

import type { TAssetInfo } from '../../types'
import { findBestMatches } from './findBestMatches'

describe('findBestMatches', () => {
  const tbtcAsset: TAssetInfo = {
    symbol: 'tBTC',
    decimals: 18,
    assetId: '1',
    existentialDeposit: '1000',
    location: { parents: 0, interior: 'Here' }
  }

  const upperTbtcAsset: TAssetInfo = {
    symbol: 'TBTC',
    decimals: 18,
    assetId: '2',
    existentialDeposit: '1000',
    location: { parents: 0, interior: 'Here' }
  }

  const dotAsset: TAssetInfo = {
    symbol: 'DOT',
    decimals: 10,
    assetId: '3',
    existentialDeposit: '1000',
    location: { parents: 0, interior: 'Here' }
  }

  const assetWithAlias: TAssetInfo = {
    symbol: 'USDT',
    decimals: 6,
    assetId: '4',
    alias: 'USDT1',
    existentialDeposit: '1000',
    location: { parents: 0, interior: 'Here' }
  }

  it('should return exact match when exact symbol exists', () => {
    const assets = [tbtcAsset, upperTbtcAsset]
    const matches = findBestMatches(assets, 'tBTC')
    expect(matches).toEqual([tbtcAsset])
  })

  it('should return all case-insensitive matches when symbol does not match exactly', () => {
    const assets = [tbtcAsset, upperTbtcAsset]
    const matches = findBestMatches(assets, 'tbtc')
    expect(matches).toEqual([tbtcAsset, upperTbtcAsset])
  })

  it('should return single match case-insensitively when only one asset exists', () => {
    const assets = [dotAsset]
    const matches = findBestMatches(assets, 'dot')
    expect(matches).toEqual([dotAsset])
  })

  it('should return empty array when no match is found', () => {
    const assets = [dotAsset]
    const matches = findBestMatches(assets, 'KSM')
    expect(matches).toEqual([])
  })

  it('should match alias property case-insensitively when no exact match exists', () => {
    const assets = [assetWithAlias]
    const matches = findBestMatches(assets, 'usdt1', 'alias')
    expect(matches).toEqual([assetWithAlias])
  })
})
