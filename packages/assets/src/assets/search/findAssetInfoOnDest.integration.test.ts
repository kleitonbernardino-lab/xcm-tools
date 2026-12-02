import { describe, expect, it } from 'vitest'

import { ForeignAbstract } from '../assetSelectors'
import { getSupportedDestinations } from '../getSupportedDestinations'
import { findAssetInfoOnDest, findAssetOnDestOrThrow } from './findAssetInfoOnDest'

describe('findAssetInfoOnDest integration (Snowbridge ERC-20)', () => {
  it('resolves local USDC (id 1337) on AssetHubPolkadot to Ethereum ERC-20 representation', () => {
    const asset = findAssetInfoOnDest('AssetHubPolkadot', 'Ethereum', { id: '1337' })
    expect(asset).not.toBeNull()
    expect(asset?.symbol).toBe('USDC')
    expect(asset?.assetId).toBe('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48')
    expect(asset?.decimals).toBe(6)
  })

  it('resolves local USDt (id 1984) on AssetHubPolkadot to Ethereum USDT representation', () => {
    const asset = findAssetInfoOnDest('AssetHubPolkadot', 'Ethereum', { id: '1984' })
    expect(asset).not.toBeNull()
    expect(asset?.symbol).toBe('USDT')
    expect(asset?.assetId).toBe('0xdac17f958d2ee523a2206206994597c13d831ec7')
    expect(asset?.decimals).toBe(6)
  })

  it('resolves local USDC1 and USDt1 ForeignAbstract aliases on AssetHubPolkadot to Ethereum', () => {
    const usdc = findAssetInfoOnDest('AssetHubPolkadot', 'Ethereum', {
      symbol: ForeignAbstract('USDC1')
    })
    expect(usdc).not.toBeNull()
    expect(usdc?.symbol).toBe('USDC')
    expect(usdc?.assetId).toBe('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48')

    const usdt = findAssetInfoOnDest('AssetHubPolkadot', 'Ethereum', {
      symbol: ForeignAbstract('USDt1')
    })
    expect(usdt).not.toBeNull()
    expect(usdt?.symbol).toBe('USDT')
    expect(usdt?.assetId).toBe('0xdac17f958d2ee523a2206206994597c13d831ec7')
  })

  it('findAssetOnDestOrThrow returns the resolved Ethereum asset without throwing', () => {
    const asset = findAssetOnDestOrThrow('AssetHubPolkadot', 'Ethereum', { id: '1337' })
    expect(asset.symbol).toBe('USDC')
    expect(asset.assetId).toBe('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48')
  })

  it('includes Ethereum in getSupportedDestinations for local USDC (id 1337)', () => {
    const destinations = getSupportedDestinations('AssetHubPolkadot', { id: '1337' })
    expect(destinations).toContain('Ethereum')
  })
})
