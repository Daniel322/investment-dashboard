import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { Retry } from '@common/utils/retry';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';

/** Повторяет только то, что сама ошибка пометила как повторяемой: так работает Bybit. */
const RETRY = new Retry({ attempts: 3, delayMs: 1_000 });

/** Криптоассет ценится в USDT-паре на Bybit, поэтому слаг — это базовая монета. */
@Injectable()
export class BybitAssetPriceAdapter implements IAssetPriceAdapter {
  public readonly assetTypes = [EAssetType.Crypto];

  constructor(
    @Inject(IBybitService)
    private readonly bybitService: IBybitService,
  ) {}

  public async getPrice(
    context: IContext,
    asset: AssetRecord,
  ): Promise<Result<Price, Error>> {
    context.startSection('bybit-asset-price.adapter.get-price');
    try {
      const slug = Slug.create(asset.slug);
      if (slug.isExceptional()) {
        return Result.fail(slug.exception);
      }

      return await RETRY.run(() =>
        this.bybitService.getPrice(context, slug.value.toTicker()),
      );
    } finally {
      context.endSection('bybit-asset-price.adapter.get-price');
    }
  }
}
