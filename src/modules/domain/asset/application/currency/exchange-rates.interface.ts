import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { ECurrency } from '@domain/asset/domain/e-currency';

export const IExchangeRates = Symbol('IExchangeRates');

/** Источник курса: цена единицы валюты в долларах. */
export type IExchangeRates = {
  rate(context: IContext, currency: ECurrency): Promise<Result<Decimal, Error>>;
};
