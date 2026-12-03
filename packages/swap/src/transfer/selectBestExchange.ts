import { convertBuilderConfig } from '@paraspell/sdk-core';

import type ExchangeChain from '../exchanges/ExchangeChain';
import type {
  TCommonRouterOptions,
  TExchangeInfo,
  TSwapTransformedOptions,
  TTransformedOptions,
} from '../types';
import { calculateFromExchangeFee } from './createSwapTx';
import { selectBestExchangeCommon } from './selectBestExchangeCommon';
import { canUseExecuteTransfer, determineFeeCalcAddress } from './utils';
import { buildExchangeApiVariant, pickExchangeApiVariant } from './utils/buildExchangeApiVariant';

export const selectBestExchange = async <TApi, TRes, TSigner, TCustomChain extends string = never>(
  options: TCommonRouterOptions<TApi, TRes, TSigner, TCustomChain>,
  originApi: TApi | undefined,
  isForFeeEstimation?: boolean,
): Promise<ExchangeChain> => {
  const { api } = options;
  const exchangeConfig = convertBuilderConfig<TApi>(api.config);
  return selectBestExchangeCommon(
    options,
    originApi,
    async (dex, assetFromExchange, assetTo, options, parsedAmount) => {
      const exchangeInfo: TExchangeInfo<TApi, TRes, TSigner, TCustomChain> = {
        ...(await buildExchangeApiVariant(dex, exchangeConfig)),
        api: await api.createApiForChain(dex.chain),
        chain: dex.chain,
        assetFrom: assetFromExchange,
        assetTo,
      };
      const originSpecified = Boolean(options.from && options.from !== dex.chain);
      const destinationSpecified = Boolean(options.to && options.to !== dex.chain);

      const destination =
        destinationSpecified && options.recipient
          ? {
              chain: options.to!,
              address: options.recipient,
            }
          : undefined;

      const origin =
        originSpecified && options.from
          ? ({
              chain: options.from,
            } as TSwapTransformedOptions<TApi, TRes, TSigner, TCustomChain>['origin'])
          : undefined;

      const canExecute = canUseExecuteTransfer(dex, {
        origin,
        destination,
      } as TSwapTransformedOptions<TApi, TRes, TSigner, TCustomChain>);

      const canSwapToRecipient = dex.supportsRecipient || destinationSpecified || canExecute;

      const modifiedOptions: TTransformedOptions<
        TCommonRouterOptions<TApi, TRes, TSigner, TCustomChain>,
        TApi,
        TRes,
        TSigner,
        TCustomChain
      > = {
        ...options,
        amount: BigInt(parsedAmount),
        exchange: exchangeInfo,
        origin,
        destination,
        // Recipient does not affect the quote. Use the sender so swapCurrency does not reject
        // exchanges without supportsRecipient when they can still swap via execute or destination leg.
        recipient: canSwapToRecipient ? options.sender : (options.recipient ?? options.sender),
        feeCalcAddress: determineFeeCalcAddress(options.sender, options.recipient),
      };
      const toDestTxFee = await calculateFromExchangeFee(modifiedOptions);

      const { amountOut } = await dex.swapCurrency(
        {
          ...modifiedOptions,
          ...pickExchangeApiVariant(modifiedOptions.exchange),
          api: modifiedOptions.exchange.api,
          assetFrom: modifiedOptions.exchange.assetFrom,
          assetTo: modifiedOptions.exchange.assetTo,
          isForFeeEstimation,
        },
        toDestTxFee,
      );
      return amountOut;
    },
  );
};
