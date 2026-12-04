import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssetOverviewAccountItemV5, RestClientV5 } from 'bybit-api';
import { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import {
  BybitAccountBalance,
  BybitBalance,
  IBybitService,
} from '../../application/bybit.service.interface';

const BALANCE_CURRENCY = 'USD';

@Injectable()
export class BybitService implements OnModuleInit, IBybitService {
  private readonly logger = new Logger(BybitService.name);
  private readonly client: RestClientV5;

  constructor(configService: ConfigService) {
    this.client = new RestClientV5({
      key: configService.getOrThrow<string>('bybit.apiKey'),
      secret: configService.getOrThrow<string>('bybit.apiSecret'),
      testnet: configService.get<boolean>('bybit.testnet', false),
    });
  }

  public async onModuleInit(): Promise<void> {
    const response = await this.client.getQueryApiKey();
    if (response.retCode !== 0) {
      throw new Error(
        `Failed to connect to Bybit: ${response.retMsg} (${response.retCode})`,
      );
    }

    this.logger.log('Successfully connected to Bybit API');
  }

  public async getPrice(
    context: IContext,
    symbol: string,
  ): Promise<Result<Price, Error>> {
    context.startSection('bybit.service.get-price');
    try {
      const response = await this.client.getTickers({
        category: 'spot',
        symbol,
      });
      if (response.retCode !== 0) {
        return Result.fail(
          new Error(
            `Failed to get ${symbol} price from Bybit: ${response.retMsg} (${response.retCode})`,
          ),
        );
      }

      const ticker = response.result.list.find(
        (item) => item.symbol === symbol,
      );
      if (ticker === undefined) {
        return Result.fail(new Error(`Ticker ${symbol} not found on Bybit`));
      }

      const price = Price.fromDecimal(ticker.lastPrice);
      if (price.isExceptional()) {
        return Result.fail(
          new Error(`Invalid ${symbol} price from Bybit: ${ticker.lastPrice}`),
        );
      }

      return Result.success(price.value);
    } catch (error) {
      return Result.fail(
        error instanceof Error ? error : new Error(String(error)),
      );
    } finally {
      context.endSection('bybit.service.get-price');
    }
  }

  public async getBalance(
    context: IContext,
  ): Promise<Result<BybitBalance, Error>> {
    context.startSection('bybit.service.get-balance');
    try {
      const response = await this.client.getAssetOverview({
        valuationCurrency: BALANCE_CURRENCY,
      });
      if (response.retCode !== 0) {
        return Result.fail(
          new Error(
            `Failed to get balance from Bybit: ${response.retMsg} (${response.retCode})`,
          ),
        );
      }

      const accounts = response.result.list;
      const funding = this.accountBalance(accounts, 'FundingAccount');
      const trading = this.accountBalance(accounts, 'UnifiedTradingAccount');
      const earn = this.accountBalance(accounts, 'Earn');
      const copyTrading = this.accountBalance(accounts, 'CopyTrading');

      return Result.success({
        currency: BALANCE_CURRENCY,
        total: funding.equity
          .plus(trading.equity)
          .plus(earn.equity)
          .plus(copyTrading.equity),
        funding,
        trading,
        earn,
        copyTrading,
      });
    } catch (error) {
      return Result.fail(
        error instanceof Error ? error : new Error(String(error)),
      );
    } finally {
      context.endSection('bybit.service.get-balance');
    }
  }

  private accountBalance(
    accounts: AssetOverviewAccountItemV5[],
    accountType: string,
  ): BybitAccountBalance {
    const account = accounts.find((item) => item.accountType === accountType);
    if (account === undefined) {
      return { equity: Price.fromMinor(0), coins: [] };
    }

    const details = [
      ...(account.coinDetail ?? []),
      ...(account.categories ?? []).flatMap((category) => category.coinDetail),
    ];
    const coins = new Map<string, Price>();
    for (const detail of details) {
      const equity = this.toPrice(detail.equity);
      coins.set(
        detail.coin,
        (coins.get(detail.coin) ?? Price.fromMinor(0)).plus(equity),
      );
    }

    return {
      equity: this.toPrice(account.totalEquity),
      coins: [...coins].map(([coin, equity]) => ({ coin, equity })),
    };
  }

  private toPrice(value: string): Price {
    const price = Price.fromDecimal(value);
    if (price.isExceptional()) {
      throw new Error(`Invalid amount from Bybit: ${value}`);
    }

    return price.value;
  }
}
