import type { TAssetInfo } from '@paraspell/assets'
import { isAssetEqual } from '@paraspell/assets'
import type { TChain, TSubstrateChain } from '@paraspell/sdk-common'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PolkadotApi } from '../../../api'
import type { TCreateSwapXcmOptions, TExchangeChain, TSwapFeeEstimates } from '../../../types'
import { getExchangeFeeAtPostTradePrice } from './getExchangeFeeAtPostTradePrice'

vi.mock('@paraspell/assets', () => ({
  isAssetEqual: vi.fn()
}))

describe('getExchangeFeeAtPostTradePrice', () => {
  const mockNativeAsset = {
    symbol: 'DOT',
    decimals: 10,
    location: { parents: 0, interior: 'Here' }
  } as unknown as TAssetInfo

  const mockFindNativeAssetInfoOrThrow = vi.fn().mockReturnValue(mockNativeAsset)

  const mockApi = {
    findNativeAssetInfoOrThrow: mockFindNativeAssetInfoOrThrow
  } as unknown as PolkadotApi<unknown, unknown, unknown>

  const defaultAssetFrom = {
    symbol: 'USDC',
    decimals: 6,
    amount: 10000n,
    location: { parents: 0, interior: 'Here' }
  } as unknown as TAssetInfo

  const defaultFeeEstimates: TSwapFeeEstimates = {
    originFee: 0n,
    originReserveFee: 1000n,
    exchangeFee: 500n,
    destReserveFee: 0n,
    destFee: 0n
  }

  const mockCalculateMinAmountOut = vi.fn()

  const createOptions = (
    overrides?: Partial<TCreateSwapXcmOptions<unknown, unknown, unknown>>
  ): TCreateSwapXcmOptions<unknown, unknown, unknown> =>
    ({
      api: mockApi,
      chain: 'Astar' as TSubstrateChain,
      exchangeChain: 'AssetHubPolkadot' as TExchangeChain,
      destChain: 'Darwinia' as TChain,
      assetInfoFrom: defaultAssetFrom,
      assetInfoTo: { symbol: 'DOT', amount: 0n },
      calculateMinAmountOut: mockCalculateMinAmountOut,
      sender: 'sender',
      recipient: 'recipient',
      ...overrides
    }) as unknown as TCreateSwapXcmOptions<unknown, unknown, unknown>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(isAssetEqual).mockReturnValue(false)
    mockFindNativeAssetInfoOrThrow.mockReturnValue(mockNativeAsset)
    mockCalculateMinAmountOut.mockReset()
  })

  it('returns exchangeFee when chain is undefined', async () => {
    const options = createOptions({ chain: undefined })
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee when destChain is undefined', async () => {
    const options = createOptions({ destChain: undefined })
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee when hasSeparateFeeAsset is true', async () => {
    const options = createOptions()
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, true)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee when exchangeChain is not an AssetHub chain', async () => {
    const options = createOptions({ exchangeChain: 'Hydration' as TExchangeChain })
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee when sold asset equals native asset', async () => {
    vi.mocked(isAssetEqual).mockReturnValue(true)
    const options = createOptions()
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee without querying minAmountOut when soldAmount is 0n', async () => {
    const options = createOptions({
      assetInfoFrom: { ...defaultAssetFrom, amount: 1500n } as unknown as TAssetInfo
    })
    // soldAmount = 1500n - 1000n (originReserve) - 500n (exchange) = 0n
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee without querying minAmountOut when soldAmount is negative', async () => {
    const options = createOptions({
      assetInfoFrom: { ...defaultAssetFrom, amount: 1200n } as unknown as TAssetInfo
    })
    // soldAmount = 1200n - 1000n - 500n = -300n (< 0n)
    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).not.toHaveBeenCalled()
  })

  it('returns exchangeFee when nativeForSoldAmount is 0n', async () => {
    const options = createOptions()
    // soldAmount = 10000n - 1000n - 500n = 8500n
    mockCalculateMinAmountOut
      .mockResolvedValueOnce(100n) // nativeForFee
      .mockResolvedValueOnce(0n) // nativeForSoldAmount is 0n

    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
  })

  it('scales fee to post-trade price when postTradeFee is greater than exchangeFee', async () => {
    const options = createOptions()
    // soldAmount = 10000n - 1000n - 500n = 8500n
    // fee = 500n
    // Assume spot price is 1:1 (nativeForFee = 500n, but for large soldAmount nativeForSoldAmount has slippage)
    // spotToAverageNumerator = nativeForFee * soldAmount = 500n * 8500n = 4_250_000n
    // If nativeForSoldAmount = 7000n (due to price impact)
    // spotToAverageDenominator = fee * nativeForSoldAmount = 500n * 7000n = 3_500_000n
    // Ratio = 4250000 / 3500000 = 1.214 -> postTradeFee > fee
    mockCalculateMinAmountOut
      .mockResolvedValueOnce(500n) // nativeForFee
      .mockResolvedValueOnce(7000n) // nativeForSoldAmount

    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBeGreaterThan(defaultFeeEstimates.exchangeFee)
    expect(mockCalculateMinAmountOut).toHaveBeenCalledWith(500n, mockNativeAsset, '0')
    expect(mockCalculateMinAmountOut).toHaveBeenCalledWith(8500n, mockNativeAsset, '0')
  })

  it('returns exchangeFee when postTradeFee is lower than exchangeFee', async () => {
    const options = createOptions()
    // If nativeForFee = 100n and nativeForSoldAmount = 10000n
    // numerator = 100 * 8500 = 850_000
    // denominator = 500 * 10000 = 5_000_000
    // postTradeFee < fee, so returns fee
    mockCalculateMinAmountOut
      .mockResolvedValueOnce(100n)
      .mockResolvedValueOnce(10000n)

    const result = await getExchangeFeeAtPostTradePrice(options, defaultFeeEstimates, false)

    expect(result).toBe(defaultFeeEstimates.exchangeFee)
  })

  it('returns exchangeFee when exchangeFee is 0n and denominator is 0n', async () => {
    const zeroFeeEstimates: TSwapFeeEstimates = {
      ...defaultFeeEstimates,
      exchangeFee: 0n
    }
    const options = createOptions()
    mockCalculateMinAmountOut
      .mockResolvedValueOnce(0n)
      .mockResolvedValueOnce(1000n)

    const result = await getExchangeFeeAtPostTradePrice(options, zeroFeeEstimates, false)

    expect(result).toBe(0n)
  })
})
