import Decimal from 'decimal.js';
import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Price } from '@common/value-objects/price';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';

export const IExchangeRates = Symbol('IExchangeRates');

/** Источник курса: цена единицы валюты в долларах. */
export type IExchangeRates = {
  rate(context: IContext, currency: ECurrency): Promise<Result<Decimal, Error>>;
};

/**
 * Курс из цены ассета наличных: рубль стоит 0,011523 $, значит за доллар
 * дают 86,78 ₽. Доллар всегда 1, без запроса. Один источник для экрана
 * и для наличных: то, по чему считается курс, — одна цена в базе.
 */
@Injectable()
export class ExchangeRates implements IExchangeRates {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
  ) {}

  public async rate(
    context: IContext,
    currency: ECurrency,
  ): Promise<Result<Decimal, Error>> {
    if (currency === ECurrency.Usd) {
      return Result.success(new Decimal(1));
    }

    context.startSection('exchange-rates.rate');
    try {
      const found = await this.assetRepository.findBySlug(context, currency);
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }

      const cash = found.value.filter(
        (record) => record.type === EAssetType.Cash,
      );
      if (cash.length === 0) {
        return Result.fail(
          new AppError(`Cash asset ${currency} is not found`),
        );
      }

      if (cash.length > 1) {
        return Result.fail(
          new AppError(`${cash.length} cash assets with slug ${currency}`),
        );
      }

      const price = new Decimal(Price.fromMinor(cash[0].price).toString());
      if (!price.greaterThan(0)) {
        return Result.fail(
          new AppError(`Cash asset ${currency} has a non-positive price`),
        );
      }

      return Result.success(price);
    } finally {
      context.endSection('exchange-rates.rate');
    }
  }
}
