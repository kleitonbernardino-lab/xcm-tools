import type { TLocation } from '@paraspell/sdk-common'
import { describe, expect, it } from 'vitest'

import type { TAssetInfo } from '../types'
import { compareLocations } from './compareLocations'

describe('compareLocations', () => {
  const dotAsset: TAssetInfo = {
    symbol: 'DOT',
    decimals: 10,
    existentialDeposit: '1000',
    location: { parents: 1, interior: 'Here' }
  }

  it('returns true when the JSON string matches the asset location exactly', () => {
    const input = JSON.stringify(dotAsset.location)
    expect(compareLocations(input, dotAsset)).toBe(true)
  })

  it('matches locations when numeric strings contain commas in the asset data', () => {
    const assetLocation: TLocation = {
      parents: 1,
      interior: {
        X3: [{ Parachain: '1000' }, { PalletInstance: '50' }, { GeneralIndex: '1,984' }]
      }
    }

    const inputLocation: TLocation = {
      parents: 1,
      interior: {
        X3: [{ Parachain: '1000' }, { PalletInstance: '50' }, { GeneralIndex: '1984' }]
      }
    }

    const asset = {
      ...dotAsset,
      location: assetLocation
    }
    const input = JSON.stringify(inputLocation)

    expect(compareLocations(input, asset)).toBe(true)
  })

  it('returns false when the input is not a JSON string', () => {
    const location: TLocation = {
      parents: 0,
      interior: 'Here'
    }

    const asset = {
      ...dotAsset,
      location
    }

    expect(compareLocations('not-json', asset)).toBe(false)
  })

  it('matches hex address strings case-insensitively', () => {
    const assetLocation: TLocation = {
      parents: 2,
      interior: {
        X2: [
          { GlobalConsensus: { Ethereum: { chainId: 1 } } },
          { AccountKey20: { network: null, key: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' } }
        ]
      }
    }
    const asset: TAssetInfo = {
      symbol: 'WETH',
      decimals: 18,
      existentialDeposit: '0',
      location: assetLocation
    }
    const inputLocation: TLocation = {
      parents: 2,
      interior: {
        X2: [
          { GlobalConsensus: { Ethereum: { chainId: 1 } } },
          { AccountKey20: { network: null, key: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' } }
        ]
      }
    }
    expect(compareLocations(JSON.stringify(inputLocation), asset)).toBe(true)
  })
})
