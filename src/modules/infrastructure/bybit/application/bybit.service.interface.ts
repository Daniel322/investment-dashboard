import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';

export type BybitCoinBalance = {
  coin: string;
  equity: number;
};

export type BybitAccountBalance = {
  equity: number;
  coins: BybitCoinBalance[];
};

export type BybitBalance = {
  currency: string;
  total: number;
  funding: BybitAccountBalance;
  trading: BybitAccountBalance;
  earn: BybitAccountBalance;
  copyTrading: BybitAccountBalance;
};

export const IBybitService = Symbol('IBybitService');

export type IBybitService = {
  getPrice(context: IContext, symbol: string): Promise<Result<number, Error>>;
  getBalance(context: IContext): Promise<Result<BybitBalance, Error>>;
};
