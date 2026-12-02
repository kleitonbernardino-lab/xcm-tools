import type {
  PolkadotApi,
  TAssetInfo,
  TDryRunFailure,
  TGetXcmFeeResult,
  TXcmFeeDetailWithForwardedXcm,
} from '@paraspell/sdk-core';
import {
  applyDecimalAbstraction,
  assertCurrencyCore,
  DryRunFailedError,
  getOriginXcmFee,
  getXcmFee,
  handleSwapExecuteTransfer,
  RoutingResolutionError,
} from '@paraspell/sdk-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type ExchangeChain from '../../exchanges/ExchangeChain';
import type { TSwapTransformedOptions } from '../../types';
import {
  buildSwapExecuteTx,
  callDexAmountOut,
  canUseExecuteTransfer,
  createSwapExecuteBuildTx,
  getSwapExecuteOriginXcmFee,
  getSwapExecuteXcmFee,
  isFilteredError,
} from './swapExecute';

vi.mock('@paraspell/sdk-core', async () => {
  const actual = await vi.importActual('@paraspell/sdk-core');
  return {
    ...actual,
    applyDecimalAbstraction: vi.fn((val: string) => BigInt(val) * 100n),
    assertCurrencyCore: vi.fn(),
    handleSwapExecuteTransfer: vi.fn(),
    getXcmFee: vi.fn(),
    getOriginXcmFee: vi.fn(),
  };
});

describe('swapExecute utils', () => {
  const mockApi = {} as PolkadotApi<unknown, unknown, unknown>;

  const dotAsset: TAssetInfo = {
    symbol: 'DOT',
    decimals: 10,
    existentialDeposit: '1000',
    location: { parents: 1, interior: 'Here' },
  };

  const usdtAsset: TAssetInfo = {
    symbol: 'USDT',
    decimals: 6,
    existentialDeposit: '1000',
    location: { parents: 0, interior: 'Here' },
  };

  const mockGetAmountOut = vi.fn();
  let mockDex: ExchangeChain;
  let mockOptions: TSwapTransformedOptions<unknown, unknown, unknown>;

  beforeEach(() => {
    vi.resetAllMocks();

    mockGetAmountOut.mockResolvedValue(1800n);

    mockDex = {
      chain: 'AssetHubPolkadot',
      getAmountOut: mockGetAmountOut,
    } as unknown as ExchangeChain;

    mockOptions = {
      api: mockApi,
      amount: 2000n,
      currencyFrom: { symbol: 'DOT' },
      currencyTo: { symbol: 'USDT' },
      sender: 'Alice',
      recipient: 'Bob',
      slippagePct: '0.5',
      exchange: {
        chain: 'AssetHubPolkadot',
        api: mockApi,
        apiType: 'PJS',
        assetFrom: dotAsset,
        assetTo: usdtAsset,
      },
      origin: {
        chain: 'Polkadot',
        assetFrom: dotAsset,
      },
      destination: {
        chain: 'Hydration',
      },
    } as unknown as TSwapTransformedOptions<unknown, unknown, unknown>;
  });

  describe('callDexAmountOut', () => {
    it('calls dex.getAmountOut with options and overrides', async () => {
      const res = await callDexAmountOut(mockDex, mockOptions, {
        amount: 500n,
        slippagePct: '1',
      });

      expect(res).toBe(1800n);
      expect(mockGetAmountOut).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 500n,
          slippagePct: '1',
          assetFrom: dotAsset,
          assetTo: usdtAsset,
        }),
      );
    });
  });

  describe('buildSwapExecuteTx', () => {
    it('clears options.origin in calculateMinAmountOut so AssetHub/Hydration do not double-deduct DEST_FEE_BUFFER_PCT', async () => {
      vi.mocked(handleSwapExecuteTransfer).mockImplementation(async params => {
        const minOut = await params.calculateMinAmountOut(1900n);
        expect(minOut).toBe(1800n);
        return 'mockTx';
      });

      const result = await buildSwapExecuteTx(mockDex, mockOptions);

      expect(result.amountOut).toBe(1800n);
      expect(result.tx).toBe('mockTx');

      expect(mockGetAmountOut).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          amount: 2000n,
          origin: mockOptions.origin,
        }),
      );

      expect(mockGetAmountOut).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          amount: 1900n,
          origin: undefined,
        }),
      );
    });

    it('sets slippagePct: "1" when feeEstimation is true', async () => {
      vi.mocked(handleSwapExecuteTransfer).mockImplementation(async params => {
        await params.calculateMinAmountOut(1500n);
        return 'feeEstimationTx';
      });

      await buildSwapExecuteTx(mockDex, mockOptions, { feeEstimation: true });

      expect(mockGetAmountOut).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          slippagePct: '1',
        }),
      );

      expect(mockGetAmountOut).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          amount: 1500n,
          origin: undefined,
          slippagePct: '1',
        }),
      );
    });

    it('preserves caller slippage and custom assetTo in calculateMinAmountOut if provided', async () => {
      const customAsset: TAssetInfo = {
        symbol: 'CUSTOM',
        decimals: 12,
        existentialDeposit: '0',
        location: { parents: 0, interior: 'Here' },
      };

      vi.mocked(handleSwapExecuteTransfer).mockImplementation(async params => {
        await params.calculateMinAmountOut(1200n, customAsset, '2.5');
        return 'customTx';
      });

      await buildSwapExecuteTx(mockDex, mockOptions);

      expect(mockGetAmountOut).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          amount: 1200n,
          assetTo: customAsset,
          origin: undefined,
          slippagePct: '2.5',
        }),
      );
    });
  });

  describe('createSwapExecuteBuildTx', () => {
    it('applies decimal abstraction when overrideAmount is given and calls buildSwapExecuteTx with feeEstimation', async () => {
      vi.mocked(handleSwapExecuteTransfer).mockResolvedValue('overrideTx');

      const buildTx = createSwapExecuteBuildTx(mockDex, mockOptions);
      const tx = await buildTx('10');

      expect(applyDecimalAbstraction).toHaveBeenCalledWith('10', dotAsset.decimals, true);
      expect(tx).toBe('overrideTx');
    });

    it('uses options.amount when overrideAmount is undefined', async () => {
      vi.mocked(handleSwapExecuteTransfer).mockResolvedValue('normalTx');

      const buildTx = createSwapExecuteBuildTx(mockDex, mockOptions);
      const tx = await buildTx();

      expect(applyDecimalAbstraction).not.toHaveBeenCalled();
      expect(tx).toBe('normalTx');
    });
  });

  describe('canUseExecuteTransfer', () => {
    it('returns true for AssetHub when origin is present', () => {
      expect(canUseExecuteTransfer(mockDex, mockOptions)).toBe(true);
    });

    it('returns true for Hydration when destination is present', () => {
      const hydraDex = { chain: 'Hydration' } as ExchangeChain;
      const opts = {
        ...mockOptions,
        origin: undefined,
        destination: { chain: 'Astar' },
      } as typeof mockOptions;
      expect(canUseExecuteTransfer(hydraDex, opts)).toBe(true);
    });

    it('returns false when neither origin nor destination is present', () => {
      const opts = {
        ...mockOptions,
        origin: undefined,
        destination: undefined,
      } as typeof mockOptions;
      expect(canUseExecuteTransfer(mockDex, opts)).toBe(false);
    });

    it('returns false for non-AssetHub and non-Hydration chain', () => {
      const acalaDex = { chain: 'Acala' } as ExchangeChain;
      expect(canUseExecuteTransfer(acalaDex, mockOptions)).toBe(false);
    });
  });

  describe('isFilteredError', () => {
    it('returns true for origin Filtered dry run error', () => {
      const dryRunFailure: TDryRunFailure<never> = {
        chainKind: 'origin',
        reason: 'Filtered',
        details: 'Filtered extrinsic',
      };
      const error = new DryRunFailedError(dryRunFailure);

      expect(isFilteredError(error)).toBe(true);
    });

    it('returns false for other errors or reasons', () => {
      const dryRunFailure: TDryRunFailure<never> = {
        chainKind: 'destination',
        reason: 'Filtered',
        details: 'Filtered',
      };
      const error = new DryRunFailedError(dryRunFailure);

      expect(isFilteredError(error)).toBe(false);
      expect(isFilteredError(new Error('general error'))).toBe(false);
    });
  });

  describe('getSwapExecuteXcmFee', () => {
    it('calls getXcmFee and returns result and amountOut', async () => {
      const feeResult = { fee: 10n } as unknown as TGetXcmFeeResult<false, string>;
      vi.mocked(getXcmFee).mockResolvedValue(feeResult);

      const res = await getSwapExecuteXcmFee(mockDex, mockOptions, false);

      expect(assertCurrencyCore).toHaveBeenCalledWith(mockOptions.currencyTo);
      expect(getXcmFee).toHaveBeenCalled();
      expect(res.amountOut).toBe(1800n);
      expect(res.result).toEqual(feeResult);
    });

    it('throws RoutingResolutionError on Hydration NoDeal error', async () => {
      const hydraDex = {
        chain: 'Hydration',
        getAmountOut: vi.fn().mockResolvedValue(1800n),
      } as unknown as ExchangeChain;

      const hydraOptions = {
        ...mockOptions,
        exchange: { ...mockOptions.exchange, chain: 'Hydration' },
      } as typeof mockOptions;

      const feeResult = {
        dryRunError: { reason: 'NoDeal' },
      } as unknown as TGetXcmFeeResult<false, string>;
      vi.mocked(getXcmFee).mockResolvedValue(feeResult);

      await expect(getSwapExecuteXcmFee(hydraDex, hydraOptions, false)).rejects.toThrow(
        RoutingResolutionError,
      );
    });
  });

  describe('getSwapExecuteOriginXcmFee', () => {
    it('calls getOriginXcmFee and returns fee details', async () => {
      const originResult = { fee: 5n } as unknown as TXcmFeeDetailWithForwardedXcm<false>;
      vi.mocked(getOriginXcmFee).mockResolvedValue(originResult);

      const res = await getSwapExecuteOriginXcmFee(mockDex, mockOptions, false);

      expect(assertCurrencyCore).toHaveBeenCalledWith(mockOptions.currencyFrom);
      expect(getOriginXcmFee).toHaveBeenCalled();
      expect(res).toEqual(originResult);
    });
  });
});
