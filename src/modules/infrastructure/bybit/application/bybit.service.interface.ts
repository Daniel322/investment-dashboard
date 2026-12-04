import { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';

export type BybitCoinBalance = {
  coin: string;
  equity: Price;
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

export const IBybitService = Symbol('IBybitService');

export type IBybitService = {
  getPrice(context: IContext, symbol: string): Promise<Result<Price, Error>>;
  getBalance(context: IContext): Promise<Result<BybitBalance, Error>>;
};
