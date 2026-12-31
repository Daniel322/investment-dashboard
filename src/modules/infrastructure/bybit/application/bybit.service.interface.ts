import { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';

export type BybitCoinBalance = {
  coin: string;
  /** Количество монеты десятичной строкой, как его отдаёт обзор активов. */
  quantity: string;
};

export type BybitAccountBalance = {
  equity: Price;
  coins: BybitCoinBalance[];
};

export type BybitBalance = {
  currency: string;
  total: Price;
  funding: BybitAccountBalance;
  trading: BybitAccountBalance;
  earn: BybitAccountBalance;
  copyTrading: BybitAccountBalance;
};

/** Запись счёта Bybit: монета и суммарное количество по всем счетам. */
export type BybitPosition = {
  coin: string;
  quantity: string;
};

export const IBybitService = Symbol('IBybitService');

export type IBybitService = {
  getPrice(context: IContext, symbol: string): Promise<Result<Price, Error>>;
  getBalance(context: IContext): Promise<Result<BybitBalance, Error>>;
  /** Количества монет по счетам Funding, Unified, Earn и Copy Trading. */
  getPositions(context: IContext): Promise<Result<BybitPosition[], Error>>;
};
