import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { QueryHandler } from '@common/query-handler/query.handler';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import {
  HistoryCandleRow,
  HistoryPointRow,
  IHistoryRepository,
} from '@application/history/infrastructure/repositories/history.repository.interface';
import { EHistoryStep } from '../history-step';
import { GetAssetHistoryQuery } from '../queries/get-asset-history.query';

/** Свеча ответа: четыре цены и число точек интервала. */
export type HistoryCandle = {
  time: Date;
  open: string;
  high: string;
  low: string;
  close: string;
  count: number;
};

/** Ответ истории цены одного актива; цены — десятичные строки в USD. */
export type AssetHistory = {
  asset_id: string;
  currency: 'usd';
  step: EHistoryStep;
  from: Date;
  to: Date;
  candles: HistoryCandle[];
};

@Injectable()
export class GetAssetHistoryQueryHandler implements QueryHandler<
  GetAssetHistoryQuery,
  AssetHistory
> {
  constructor(
    @Inject(IAssetRepository)
    private readonly assetRepository: IAssetRepository,
    @Inject(IHistoryRepository)
    private readonly historyRepository: IHistoryRepository,
  ) {}

  public async handle(
    context: IContext,
    query: GetAssetHistoryQuery,
  ): Promise<Result<AssetHistory, Error>> {
    context.startSection('get-asset-history.handler.handle');
    try {
      const asset = await this.assetRepository.findById(context, query.assetId);
      if (asset.isExceptional()) {
        return Result.fail(asset.exception);
      }
      if (asset.value === undefined) {
        return Result.fail(
          new NotFoundError(`Asset ${query.assetId} not found`),
        );
      }

      const history = query.history;
      const candles =
        history.step === EHistoryStep.Point
          ? await this.rawPoints(context, query.assetId, history)
          : await this.intervalCandles(context, query.assetId, history);
      if (candles.isExceptional()) {
        return Result.fail(candles.exception);
      }

      return Result.success({
        asset_id: query.assetId,
        currency: 'usd',
        step: history.step,
        from: history.from,
        to: history.to,
        candles: candles.value,
      });
    } finally {
      context.endSection('get-asset-history.handler.handle');
    }
  }

  /** Точки без агрегации: каждая точка даёт свечу с одной ценой и count=1. */
  private async rawPoints(
    context: IContext,
    assetId: string,
    history: GetAssetHistoryQuery['history'],
  ): Promise<Result<HistoryCandle[], Error>> {
    const points = await this.historyRepository.points(
      context,
      assetId,
      history.from,
      history.to,
    );
    if (points.isExceptional()) {
      return Result.fail(points.exception);
    }

    return Result.success(
      points.value.map((point: HistoryPointRow): HistoryCandle => {
        const price = this.toPrice(point.price);
        return {
          time: point.time,
          open: price,
          high: price,
          low: price,
          close: price,
          count: 1,
        };
      }),
    );
  }

  /** Свечи интервала: цены из строки агрегации, число точек из count. */
  private async intervalCandles(
    context: IContext,
    assetId: string,
    history: GetAssetHistoryQuery['history'],
  ): Promise<Result<HistoryCandle[], Error>> {
    const rows = await this.historyRepository.candles(
      context,
      assetId,
      history.from,
      history.to,
      history.step,
    );
    if (rows.isExceptional()) {
      return Result.fail(rows.exception);
    }

    return Result.success(
      rows.value.map((row: HistoryCandleRow): HistoryCandle => ({
        time: row.bucket,
        open: this.toPrice(row.open),
        high: this.toPrice(row.high),
        low: this.toPrice(row.low),
        close: this.toPrice(row.close),
        count: Number(row.count),
      })),
    );
  }

  /** Цена из целых единиц 1e-8 USD строкой → десятичная строка USD. */
  private toPrice(minor: string): string {
    return Price.fromMinor(Number(minor)).toString();
  }
}
