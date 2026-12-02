import type { TAssetInfo } from '@paraspell/assets'
import { describe, expect, it } from 'vitest'

import type { TXcmFeeHopInfo } from '../../types'
import { aggregateHopFees } from './aggregateHopFees'

describe('aggregateHopFees', () => {
  const dotAsset: TAssetInfo = {
    symbol: 'DOT',
    decimals: 10,
    assetId: 'dot',
    location: { parents: 0, interior: { Here: null } },
    existentialDeposit: '1000000000'
  }

  const usdtAsset: TAssetInfo = {
    symbol: 'USDT',
    decimals: 6,
    assetId: '1984',
    location: { parents: 0, interior: { X2: [{ PalletInstance: 50 }, { GeneralIndex: 1984 }] } },
    existentialDeposit: '1000000'
  }

  it('aggregates non-bridge hop fees matching the target asset', () => {
    const hops: TXcmFeeHopInfo[] = [
      {
        chain: 'AssetHubPolkadot',
        result: { fee: 50000000n, asset: dotAsset, feeType: 'dryRun' }
      },
      {
        chain: 'Hydration',
        result: { fee: 20000000n, asset: dotAsset, feeType: 'dryRun' }
      }
    ]

    const result = aggregateHopFees(hops, dotAsset)
    expect(result.totalHopFee).toBe(70000000n)
    expect(result.bridgeFee).toBeUndefined()
  })

  it('does not include BridgeHub hops in totalHopFee, but reports bridgeFee', () => {
    const hops: TXcmFeeHopInfo[] = [
      {
        chain: 'BridgeHubPolkadot',
        result: { fee: 16424043899n, asset: dotAsset, feeType: 'dryRun' }
      },
      {
        chain: 'AssetHubPolkadot',
        result: { fee: 389412327n, asset: dotAsset, feeType: 'dryRun' }
      }
    ]

    const result = aggregateHopFees(hops, dotAsset)
    expect(result.totalHopFee).toBe(389412327n)
    expect(result.bridgeFee).toBe(16424043899n)
  })

  it('returns totalHopFee 0n and bridgeFee when only BridgeHub hop is present (Snowbridge)', () => {
    const hops: TXcmFeeHopInfo[] = [
      {
        chain: 'BridgeHubPolkadot',
        result: { fee: 16424043899n, asset: dotAsset, feeType: 'dryRun' }
      }
    ]

    const result = aggregateHopFees(hops, dotAsset)
    expect(result.totalHopFee).toBe(0n)
    expect(result.bridgeFee).toBe(16424043899n)
  })

  it('handles hops with undefined chain without throwing', () => {
    const hops = [
      {
        chain: undefined as unknown as string,
        result: { fee: 1000n, asset: dotAsset, feeType: 'dryRun' }
      }
    ] as unknown as TXcmFeeHopInfo[]

    const result = aggregateHopFees(hops, dotAsset)
    expect(result.totalHopFee).toBe(1000n)
    expect(result.bridgeFee).toBeUndefined()
  })

  it('ignores hop fees with different assets', () => {
    const hops: TXcmFeeHopInfo[] = [
      {
        chain: 'AssetHubPolkadot',
        result: { fee: 50000000n, asset: usdtAsset, feeType: 'dryRun' }
      }
    ]

    const result = aggregateHopFees(hops, dotAsset)
    expect(result.totalHopFee).toBe(0n)
    expect(result.bridgeFee).toBeUndefined()
  })

  it('handles empty hops array', () => {
    const result = aggregateHopFees([], dotAsset)
    expect(result.totalHopFee).toBe(0n)
    expect(result.bridgeFee).toBeUndefined()
  })
})
