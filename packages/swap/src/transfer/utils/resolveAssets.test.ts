import type { PolkadotApi, TAssetInfo } from '@paraspell/sdk-core';
import {
  findAssetInfo,
  findAssetInfoOrThrow,
  getSupportedAssetsImpl,
} from '@paraspell/sdk-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getExchangeAsset, getExchangeAssetByOriginAsset } from '../../assets';
import type ExchangeChain from '../../exchanges/ExchangeChain';
import type { TTransferBaseOptions } from '../../types';
import { resolveAssets } from './resolveAssets';

vi.mock('@paraspell/sdk-core', { spy: true });

vi.mock('../../assets');

const dex = {
  chain: 'CHAIN_A',
  exchangeChain: 'EXCHANGE_CHAIN_B',
} as unknown as ExchangeChain;

describe('resolveAssets', () => {
  beforeEach(() => {
    vi.mocked(getSupportedAssetsImpl).mockReturnValue([]);
  });

  const mockAssetFromExchange: TAssetInfo = {
    symbol: 'BTC_EXCHANGE',
    decimals: 8,
    existentialDeposit: '1000',
    location: { parents: 1, interior: 'Here' },
  };
  const mockAssetTo: TAssetInfo = {
    symbol: 'ETH_EXCHANGE',
    decimals: 8,
    existentialDeposit: '1000',
    location: { parents: 1, interior: 'Here' },
  };

  it('returns correct assets when origin is not specified', () => {
    const options = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return mockAssetFromExchange;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    const result = resolveAssets(dex, options);
    expect(result).toEqual({
      assetFromOrigin: undefined,
      assetFromExchange: mockAssetFromExchange,
      assetTo: mockAssetTo,
    });
  });

  it('returns correct assets when origin is specified and found', () => {
    const options = {
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    const mockAssetFromOrigin = { symbol: 'BTC_ORIGIN', decimals: 8 } as TAssetInfo;

    vi.mocked(findAssetInfo).mockReturnValueOnce(mockAssetFromOrigin);
    vi.mocked(getExchangeAssetByOriginAsset).mockReturnValueOnce(mockAssetFromExchange);
    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    const result = resolveAssets(dex, options);
    expect(result).toEqual({
      assetFromOrigin: mockAssetFromOrigin,
      assetFromExchange: mockAssetFromExchange,
      assetTo: mockAssetTo,
    });
  });

  it('throws error when origin is specified but asset from origin is not found', () => {
    const options = {
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(findAssetInfo).mockReturnValueOnce(null);
    expect(() => resolveAssets(dex, options)).toThrow();
  });

  it('throws error when asset from exchange is not found (origin specified)', () => {
    const options = {
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    const mockAssetFromOrigin = { symbol: 'BTC_ORIGIN' } as TAssetInfo;
    vi.mocked(findAssetInfo).mockReturnValueOnce(mockAssetFromOrigin);
    vi.mocked(getExchangeAssetByOriginAsset).mockReturnValueOnce(undefined);

    expect(() => resolveAssets(dex, options)).toThrow();
  });

  it('throws error when asset from exchange is not found (non-origin specified)', () => {
    const options = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return null;
      if ('symbol' in currency && currency.symbol === 'ETH')
        return {
          symbol: 'ETH_EXCHANGE',
          decimals: 8,
          existentialDeposit: '1000',
          location: { parents: 1, interior: 'Here' },
        };
      return null;
    });

    expect(() => resolveAssets(dex, options)).toThrow();
  });

  it('throws error with bigint values serialized when currency to is not found', () => {
    const options: Parameters<typeof resolveAssets>[1] = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { location: { parents: 1, interior: { X1: { GeneralIndex: 1984n } } } },
    };

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) =>
      'symbol' in currency && currency.symbol === 'BTC' ? mockAssetFromExchange : null,
    );

    expect(() => resolveAssets(dex, options)).toThrow(
      'Currency to {"location":{"parents":1,"interior":{"X1":{"GeneralIndex":"1984"}}}} not found in CHAIN_A.',
    );
  });

  it('throws error with bigint values serialized when fee asset is not found in origin', () => {
    const options: Parameters<typeof resolveAssets>[1] = {
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
      feeAsset: { location: { parents: 1, interior: { X1: { GeneralIndex: 1984n } } } },
    };

    vi.mocked(findAssetInfo).mockReturnValueOnce(mockAssetFromExchange).mockReturnValueOnce(null);
    vi.mocked(getExchangeAssetByOriginAsset).mockReturnValueOnce(mockAssetFromExchange);
    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) =>
      'symbol' in currency && currency.symbol === 'ETH' ? mockAssetTo : null,
    );

    expect(() => resolveAssets(dex, options)).toThrow(
      'Fee asset {"location":{"parents":1,"interior":{"X1":{"GeneralIndex":"1984"}}}} not found in Astar.',
    );
  });

  it('throws not swappable error when origin not specified and asset exists in SDK but not on exchange', () => {
    const options = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return null;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    const asset: TAssetInfo = {
      symbol: 'BTC',
      decimals: 8,
      existentialDeposit: '1000',
      location: { parents: 1, interior: 'Here' },
    };

    vi.mocked(findAssetInfo).mockReturnValueOnce(asset);

    expect(() => resolveAssets(dex, options)).toThrow('is not swappable');
  });

  it('throws error when destination specified and asset to is not supported', () => {
    const options = {
      to: 'Acala',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return mockAssetFromExchange;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    expect(() => resolveAssets(dex, options)).toThrow();
  });

  it('returns correct assets when destination is specified and supported', () => {
    const options = {
      to: 'Acala',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return mockAssetFromExchange;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });
    vi.mocked(getSupportedAssetsImpl).mockReturnValue([mockAssetTo]);

    const result = resolveAssets(dex, options);
    expect(getSupportedAssetsImpl).toHaveBeenCalledWith(dex.chain, 'Acala');
    expect(result).toEqual({
      assetFromOrigin: undefined,
      assetFromExchange: mockAssetFromExchange,
      assetTo: mockAssetTo,
    });
  });

  it('returns correct assets when both origin and destination are specified and valid', () => {
    const options = {
      from: 'Astar',
      to: 'Acala',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    const mockAssetFromOrigin = { symbol: 'BTC_ORIGIN', decimals: 8 } as TAssetInfo;

    vi.mocked(findAssetInfo).mockReturnValueOnce(mockAssetFromOrigin);
    vi.mocked(getExchangeAssetByOriginAsset).mockReturnValueOnce(mockAssetFromExchange);
    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });
    vi.mocked(getSupportedAssetsImpl).mockReturnValue([mockAssetTo]);

    const result = resolveAssets(dex, options);
    expect(getExchangeAssetByOriginAsset).toHaveBeenCalledWith(
      'Astar',
      dex.chain,
      mockAssetFromOrigin,
    );
    expect(result).toEqual({
      assetFromOrigin: mockAssetFromOrigin,
      assetFromExchange: mockAssetFromExchange,
      assetTo: mockAssetTo,
    });
  });

  it('throws error when feeAsset resolves but is not a valid fee asset', () => {
    const feeLocation = { parents: 1, interior: { X1: { PalletInstance: 50 } } };

    const options = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
      feeAsset: { symbol: 'USDT' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return mockAssetFromExchange;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      if ('symbol' in currency && currency.symbol === 'USDT')
        return { symbol: 'USDT', decimals: 6, existentialDeposit: '1000', location: feeLocation };
      return null;
    });

    vi.mocked(findAssetInfoOrThrow).mockReturnValue({
      symbol: 'USDT',
      decimals: 6,
      existentialDeposit: '1000',
      location: feeLocation,
      isFeeAsset: false,
    });

    expect(() => resolveAssets(dex, options)).toThrow('is not a valid fee asset');
  });

  it('throws error when feeAsset is not found on the exchange chain', () => {
    const options = {
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
      feeAsset: { symbol: 'UNKNOWN' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'BTC') return mockAssetFromExchange;
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    expect(() => resolveAssets(dex, options)).toThrow(
      'Fee asset {"symbol":"UNKNOWN"} not found in CHAIN_A.',
    );
    expect(findAssetInfoOrThrow).not.toHaveBeenCalled();
  });

  it('keeps origin fee asset when it has no representation on the exchange chain', () => {
    const mockFeeAssetFromOrigin: TAssetInfo = {
      symbol: 'USDT_ORIGIN',
      decimals: 6,
      existentialDeposit: '1000',
      location: { parents: 1, interior: { X1: { PalletInstance: 50 } } },
      isFeeAsset: true,
    };

    const options = {
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
      feeAsset: { symbol: 'USDT' },
    } as TTransferBaseOptions<unknown, unknown, unknown>;

    const mockAssetFromOrigin = { symbol: 'BTC_ORIGIN', decimals: 8 } as TAssetInfo;

    vi.mocked(findAssetInfo)
      .mockReturnValueOnce(mockAssetFromOrigin)
      .mockReturnValueOnce(mockFeeAssetFromOrigin);
    vi.mocked(getExchangeAssetByOriginAsset)
      .mockReturnValueOnce(mockAssetFromExchange)
      .mockReturnValueOnce(undefined);
    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });
    vi.mocked(findAssetInfoOrThrow).mockReturnValue(mockFeeAssetFromOrigin);

    const result = resolveAssets(dex, options);
    expect(result).toEqual({
      assetFromOrigin: mockAssetFromOrigin,
      assetFromExchange: mockAssetFromExchange,
      assetTo: mockAssetTo,
      feeAssetFromOrigin: mockFeeAssetFromOrigin,
      feeAssetFromExchange: undefined,
    });
  });

  it('uses api.findAssetInfo and passes api._customCtx to getExchangeAssetByOriginAsset and getSupportedAssetsImpl', () => {
    const customCtx = { customAssets: {} } as unknown as PolkadotApi<
      unknown,
      unknown,
      unknown
    >['_customCtx'];
    const mockCustomOriginAsset = { symbol: 'CUSTOM_ORIGIN', decimals: 18 } as TAssetInfo;
    const mockCustomExchangeAsset = { symbol: 'CUSTOM_EXCHANGE', decimals: 18 } as TAssetInfo;
    const mockCustomDestAsset = { symbol: 'CUSTOM_DEST', decimals: 18 } as TAssetInfo;

    const findAssetInfo = vi.fn().mockReturnValue(mockCustomOriginAsset);
    const mockApiWithCtx = {
      _customCtx: customCtx,
      findAssetInfo,
      findAssetInfoOrThrow: vi.fn(),
    } as unknown as PolkadotApi<unknown, unknown, unknown>;

    const options = {
      api: mockApiWithCtx,
      from: 'Astar',
      to: 'Acala',
      currencyFrom: { symbol: 'CUSTOM_ORIGIN' },
      currencyTo: { symbol: 'CUSTOM_DEST' },
    } as unknown as Parameters<typeof resolveAssets>[1];

    vi.mocked(getExchangeAssetByOriginAsset).mockReturnValue(mockCustomExchangeAsset);
    vi.mocked(getExchangeAsset).mockReturnValue(mockCustomDestAsset);
    vi.mocked(getSupportedAssetsImpl).mockReturnValue([mockCustomDestAsset]);

    const result = resolveAssets(dex, options);

    expect(findAssetInfo).toHaveBeenCalledWith(
      'Astar',
      options.currencyFrom,
      dex.chain,
    );
    expect(getExchangeAssetByOriginAsset).toHaveBeenCalledWith(
      'Astar',
      dex.chain,
      mockCustomOriginAsset,
      customCtx,
    );
    expect(getSupportedAssetsImpl).toHaveBeenCalledWith(dex.chain, 'Acala', customCtx);
    expect(result).toEqual({
      assetFromOrigin: mockCustomOriginAsset,
      assetFromExchange: mockCustomExchangeAsset,
      assetTo: mockCustomDestAsset,
    });
  });

  it('uses api.findAssetInfoOrThrow with custom fee asset when feeAsset is specified', () => {
    const customCtx = { customAssets: {} } as unknown as PolkadotApi<
      unknown,
      unknown,
      unknown
    >['_customCtx'];
    const feeLocation = { parents: 1, interior: { X1: { PalletInstance: 99 } } };
    const mockBtcOrigin = { symbol: 'BTC', decimals: 8 } as TAssetInfo;
    const mockCustomFeeAsset = {
      symbol: 'CUSTOM_FEE',
      decimals: 18,
      location: feeLocation,
      isFeeAsset: true,
    } as TAssetInfo;

    const findAssetInfoOrThrow = vi.fn().mockReturnValue(mockCustomFeeAsset);
    const mockApiWithCtx = {
      _customCtx: customCtx,
      findAssetInfo: vi.fn().mockImplementation((_chain: string, curr: unknown) => {
        const symbol =
          typeof curr === 'object' && curr !== null && 'symbol' in curr
            ? (curr as { symbol: string }).symbol
            : undefined;
        if (symbol === 'BTC') return mockBtcOrigin;
        if (symbol === 'CUSTOM_FEE') return mockCustomFeeAsset;
        return null;
      }),
      findAssetInfoOrThrow,
    } as unknown as PolkadotApi<unknown, unknown, unknown>;

    const options = {
      api: mockApiWithCtx,
      from: 'Astar',
      currencyFrom: { symbol: 'BTC' },
      currencyTo: { symbol: 'ETH' },
      feeAsset: { symbol: 'CUSTOM_FEE' },
    } as unknown as Parameters<typeof resolveAssets>[1];

    vi.mocked(getExchangeAssetByOriginAsset).mockImplementation((_from, _dexChain, asset) => {
      if (asset.symbol === 'BTC') return mockAssetFromExchange;
      if (asset.symbol === 'CUSTOM_FEE') return mockCustomFeeAsset;
      return undefined;
    });
    vi.mocked(getExchangeAsset).mockImplementation((_exchangeChain, currency) => {
      if ('symbol' in currency && currency.symbol === 'ETH') return mockAssetTo;
      return null;
    });

    const result = resolveAssets(dex, options);

    expect(findAssetInfoOrThrow).toHaveBeenCalledWith(
      'Astar',
      { location: feeLocation },
      null,
    );
    expect(result.feeAssetFromOrigin).toEqual(mockCustomFeeAsset);
  });
});
