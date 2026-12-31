import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Decimal from 'decimal.js';
import { AssetOverviewAccountItemV5, RestClientV5 } from 'bybit-api';
import { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { BybitError } from './bybit.error';
import {
  BybitAccountBalance,
  BybitBalance,
  BybitPosition,
  IBybitService,
} from '@infrastructure/bybit/application/bybit.service.interface';

const BALANCE_CURRENCY = 'USD';
const HTTP_OK = 200;
/** Коды Bybit из тела ответа, при которых сбой обычно проходит сам. */
const RETRIABLE_CODES = new Set([10000, 10006, 10016]);
/** Счета, количества монет которых входят в позиции и в USD-итог. */
const ACCOUNT_TYPES = [
  'FundingAccount',
  'UnifiedTradingAccount',
  'Earn',
  'CopyTrading',
];

/**
 * Форма, в которой bybit-api бросает сбойный HTTP-ответ: не Error, а простой объект.
 */
type BybitHttpFailure = {
  code: number;
  message?: string;
  body?: { retCode?: number; retMsg?: string } | string;
};

@Injectable()
export class BybitService implements OnModuleInit, IBybitService {
  private readonly logger = new Logger(BybitService.name);
  private readonly client: RestClientV5;

  constructor(configService: ConfigService) {
    this.client = new RestClientV5(
      {
        key: configService.getOrThrow<string>('bybit.apiKey'),
        secret: configService.getOrThrow<string>('bybit.apiSecret'),
        testnet: configService.get<boolean>('bybit.testnet', false),
      },
      // В bybit-api таймаут по умолчанию 5 минут, поэтому он задаётся явно.
      { timeout: configService.getOrThrow<number>('bybit.timeoutMs') },
    );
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
          new BybitError(
            `Failed to get ${symbol} price from Bybit: ${response.retMsg} (${response.retCode})`,
            {
              status: HTTP_OK,
              code: response.retCode,
              retriable: RETRIABLE_CODES.has(response.retCode),
            },
          ),
        );
      }

      const ticker = response.result.list.find(
        (item) => item.symbol === symbol,
      );
      if (ticker === undefined) {
        return Result.fail(
          new BybitError(`Ticker ${symbol} not found on Bybit`, {
            status: HTTP_OK,
            retriable: false,
          }),
        );
      }

      const price = Price.fromDecimal(ticker.lastPrice);
      if (price.isExceptional()) {
        return Result.fail(
          new BybitError(
            `Invalid ${symbol} price from Bybit: ${ticker.lastPrice}`,
            {
              status: HTTP_OK,
              retriable: false,
            },
          ),
        );
      }

      return Result.success(price.value);
    } catch (error) {
      return Result.fail(this.toError(`${symbol} price`, error));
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
          new BybitError(
            `Failed to get balance from Bybit: ${response.retMsg} (${response.retCode})`,
            {
              status: HTTP_OK,
              code: response.retCode,
              retriable: RETRIABLE_CODES.has(response.retCode),
            },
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
      return Result.fail(this.toError('balance', error));
    } finally {
      context.endSection('bybit.service.get-balance');
    }
  }

  /** Количества монет по тем же четырём счетам, что и в USD-итоге. */
  public async getPositions(
    context: IContext,
  ): Promise<Result<BybitPosition[], Error>> {
    context.startSection('bybit.service.get-positions');
    try {
      const response = await this.client.getAssetOverview({
        valuationCurrency: BALANCE_CURRENCY,
      });
      if (response.retCode !== 0) {
        return Result.fail(
          new BybitError(
            `Failed to get positions from Bybit: ${response.retMsg} (${response.retCode})`,
            {
              status: HTTP_OK,
              code: response.retCode,
              retriable: RETRIABLE_CODES.has(response.retCode),
            },
          ),
        );
      }

      const quantities = new Map<string, Decimal>();
      for (const account of response.result.list) {
        if (!ACCOUNT_TYPES.includes(account.accountType)) {
          continue;
        }

        const details = [
          ...(account.coinDetail ?? []),
          ...(account.categories ?? []).flatMap(
            (category) => category.coinDetail,
          ),
        ];
        for (const detail of details) {
          const amount = this.toDecimal(detail.equity);
          quantities.set(
            detail.coin,
            (quantities.get(detail.coin) ?? new Decimal(0)).plus(amount),
          );
        }
      }

      return Result.success(
        [...quantities]
          .map(([coin, quantity]) => ({ coin, quantity: quantity.toFixed() }))
          .sort((left, right) => left.coin.localeCompare(right.coin)),
      );
    } catch (error) {
      return Result.fail(this.toError('positions', error));
    } finally {
      context.endSection('bybit.service.get-positions');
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
    const coins = new Map<string, Decimal>();
    for (const detail of details) {
      const quantity = this.toDecimal(detail.equity);
      coins.set(
        detail.coin,
        (coins.get(detail.coin) ?? new Decimal(0)).plus(quantity),
      );
    }

    return {
      equity: this.toPrice(account.totalEquity),
      coins: [...coins].map(([coin, quantity]) => ({
        coin,
        quantity: quantity.toFixed(),
      })),
    };
  }

  /** Приводит строку ответа к десятичному числу; нечисловое — 0. */
  private toDecimal(value: string): Decimal {
    try {
      const decimal = new Decimal(value);
      return decimal.isFinite() ? decimal : new Decimal(0);
    } catch {
      return new Decimal(0);
    }
  }

  private toPrice(value: string): Price {
    const price = Price.fromDecimal(value);
    if (price.isExceptional()) {
      throw new BybitError(`Invalid amount from Bybit: ${value}`, {
        retriable: false,
      });
    }

    return price.value;
  }

  /** Приводит любое брошенное bybit-api значение к BybitError. */
  private toError(subject: string, error: unknown): BybitError {
    if (error instanceof BybitError) {
      return error;
    }

    const prefix = `Failed to get ${subject} from Bybit`;
    if (isHttpFailure(error)) {
      const code =
        typeof error.body === 'object' ? error.body?.retCode : undefined;
      const retMsg =
        typeof error.body === 'object' ? error.body?.retMsg : undefined;
      return new BybitError(
        `${prefix}: HTTP ${error.code}${code === undefined ? '' : ` (${retMsg} ${code})`}`,
        {
          status: error.code,
          code,
          retriable: isRetriable(error.code, code),
          cause: error,
        },
      );
    }

    // Запрос отправлен, но ответа не было (таймаут, обрыв соединения): bybit-api пробрасывает ошибку транспорта.
    if (error instanceof Error) {
      return new BybitError(`${prefix}: ${error.message}`, {
        retriable: true,
        cause: error,
      });
    }

    // Остальное — ошибки подготовки запроса, bybit-api бросает их строкой.
    return new BybitError(`${prefix}: ${String(error)}`, {
      retriable: false,
      cause: error,
    });
  }
}

function isHttpFailure(error: unknown): error is BybitHttpFailure {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'number' &&
    'body' in error
  );
}

function isRetriable(status?: number, code?: number): boolean {
  if (status === 429 || (status !== undefined && status >= 500)) {
    return true;
  }

  return code !== undefined && RETRIABLE_CODES.has(code);
}
