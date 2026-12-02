import type { PolkadotApi } from '@paraspell/sdk-core';
import {
  findAssetInfo,
  findAssetInfoOrThrow,
  getSupportedAssetsImpl,
  isAssetEqual,
  replaceBigInt,
  RoutingResolutionError,
} from '@paraspell/sdk-core';

import { getExchangeAsset, getExchangeAssetByOriginAsset } from '../../assets';
import type ExchangeChain from '../../exchanges/ExchangeChain';
import type { TTransferBaseOptions } from '../../types';

export type TResolveAssetsOptions<
  TApi = unknown,
  TRes = unknown,
  TSigner = unknown,
  TCustomChain extends string = never,
> = Pick<
  TTransferBaseOptions<TApi, TRes, TSigner>,
  'from' | 'to' | 'currencyFrom' | 'currencyTo' | 'feeAsset'
> & {
  api?: PolkadotApi<TApi, TRes, TSigner, TCustomChain>;
};

export const resolveAssets = <
  TApi = unknown,
  TRes = unknown,
  TSigner = unknown,
  TCustomChain extends string = never,
>(
  dex: ExchangeChain,
  {
    api,
    from,
    to,
    currencyFrom,
    currencyTo,
    feeAsset,
  }: TResolveAssetsOptions<TApi, TRes, TSigner, TCustomChain>,
) => {
  const originSpecified = from && from !== dex.chain;
  const destinationSpecified = to && to !== dex.chain;

  const assetFromOrigin = originSpecified
    ? api?.findAssetInfo
      ? api.findAssetInfo(from, currencyFrom, dex.chain)
      : findAssetInfo(from, currencyFrom, dex.chain)
    : undefined;

  if (originSpecified && !assetFromOrigin) {
    throw new RoutingResolutionError(
      `Currency from ${JSON.stringify(currencyFrom, replaceBigInt)} not found in ${from}.`,
    );
  }

  const customCtx = api?._customCtx;

  const assetFromExchange =
    originSpecified && assetFromOrigin
      ? customCtx
        ? getExchangeAssetByOriginAsset(from, dex.chain, assetFromOrigin, customCtx)
        : getExchangeAssetByOriginAsset(from, dex.chain, assetFromOrigin)
      : getExchangeAsset(dex.chain, currencyFrom);

  if (!assetFromExchange) {
    const exchangeHasAsset =
      !originSpecified &&
      (api?.findAssetInfo
        ? api.findAssetInfo(dex.chain, currencyFrom)
        : findAssetInfo(dex.chain, currencyFrom));
    if (exchangeHasAsset) {
      throw new RoutingResolutionError(
        `Currency from ${JSON.stringify(currencyFrom, replaceBigInt)} exists in ${dex.chain} but is not swappable on ${dex.chain}.`,
      );
    }
    throw new RoutingResolutionError(
      `Currency from ${JSON.stringify(currencyFrom, replaceBigInt)} not found in ${dex.chain}.`,
    );
  }

  const assetTo = getExchangeAsset(dex.chain, currencyTo);

  if (!assetTo) {
    throw new RoutingResolutionError(
      `Currency to ${JSON.stringify(currencyTo, replaceBigInt)} not found in ${dex.chain}.`,
    );
  }

  if (destinationSpecified && to) {
    const supportedDestAssets = customCtx
      ? getSupportedAssetsImpl(dex.chain, to, customCtx)
      : getSupportedAssetsImpl(dex.chain, to);

    if (!supportedDestAssets.some((asset) => isAssetEqual(asset, assetTo))) {
      throw new RoutingResolutionError(
        `Currency to ${JSON.stringify(currencyTo, replaceBigInt)} not supported by ${to}.`,
      );
    }
  }

  const feeAssetFromOrigin =
    feeAsset && originSpecified
      ? ((api?.findAssetInfo
          ? api.findAssetInfo(from, feeAsset, dex.chain)
          : findAssetInfo(from, feeAsset, dex.chain)) ?? undefined)
      : undefined;

  if (feeAsset && originSpecified && !feeAssetFromOrigin) {
    throw new RoutingResolutionError(
      `Fee asset ${JSON.stringify(feeAsset, replaceBigInt)} not found in ${from}.`,
    );
  }

  const feeAssetFromExchange = feeAsset
    ? from && feeAssetFromOrigin
      ? customCtx
        ? getExchangeAssetByOriginAsset(from, dex.chain, feeAssetFromOrigin, customCtx)
        : getExchangeAssetByOriginAsset(from, dex.chain, feeAssetFromOrigin)
      : (getExchangeAsset(dex.chain, feeAsset) ?? undefined)
    : undefined;

  if (feeAsset && !feeAssetFromOrigin && !feeAssetFromExchange) {
    throw new RoutingResolutionError(
      `Fee asset ${JSON.stringify(feeAsset, replaceBigInt)} not found in ${dex.chain}.`,
    );
  }

  const resolvedFeeAssetLocation = feeAssetFromOrigin?.location ?? feeAssetFromExchange?.location;

  if (feeAsset && resolvedFeeAssetLocation) {
    const sdkAsset = api?.findAssetInfoOrThrow
      ? api.findAssetInfoOrThrow(
          from ?? dex.chain,
          { location: resolvedFeeAssetLocation },
          null,
        )
      : findAssetInfoOrThrow(
          from ?? dex.chain,
          { location: resolvedFeeAssetLocation },
          null,
        );
    if (!sdkAsset.isFeeAsset) {
      throw new RoutingResolutionError(
        `Asset ${JSON.stringify(feeAsset, replaceBigInt)} is not a valid fee asset in ${from ?? dex.chain}.`,
      );
    }
  }

  return {
    assetFromOrigin,
    assetFromExchange,
    assetTo,
    feeAssetFromOrigin,
    feeAssetFromExchange,
  };
};
