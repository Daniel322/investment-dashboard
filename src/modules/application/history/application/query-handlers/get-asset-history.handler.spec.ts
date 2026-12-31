import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IContext } from '@common/context/context.interface';
import { EHistoryStep } from '../history-step';
import { HistoryQuery } from '../history.query';
import {
  HistoryCandleRow,
  HistoryPointRow,
  IHistoryRepository,
} from '@application/history/infrastructure/repositories/history.repository.interface';
import { GetAssetHistoryQuery } from '../queries/get-asset-history.query';
import { GetAssetHistoryQueryHandler } from './get-asset-history.handler';

describe('GetAssetHistoryQueryHandler', () => {
  const assetId = '01890a5d-ac96-774b-bcce-b302099a8057';
  const context = createContext();

  const asset: AssetRecord = {
    id: assetId,
    name: 'BTC',
    slug: 'btc',
    type: EAssetType.Crypto,
    price: 5030780000000,
    rate: 0,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };

  let findById: jest.MockedFunction<IAssetRepository['findById']>;
  let points: jest.MockedFunction<IHistoryRepository['points']>;
  let candles: jest.MockedFunction<IHistoryRepository['candles']>;
  let handler: GetAssetHistoryQueryHandler;

  beforeEach(() => {
    findById = jest.fn().mockResolvedValue(Result.success(asset));
    points = jest.fn().mockResolvedValue(Result.success([]));
    candles = jest.fn().mockResolvedValue(Result.success([]));
    handler = new GetAssetHistoryQueryHandler(
      fake<IAssetRepository>({ findById }),
      fake<IHistoryRepository>({ points, candles }),
    );
  });

  it('fails with not found when the asset does not exist', async () => {
    findById.mockResolvedValue(Result.success(undefined));

    const result = await handler.handle(context, query(EHistoryStep.Day));

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBeInstanceOf(NotFoundError);
    expect(result.exception.message).toBe(`Asset ${assetId} not found`);
    expect(points).not.toHaveBeenCalled();
    expect(candles).not.toHaveBeenCalled();
  });

  it('responds with the interval and the usd currency', async () => {
    const result = await handler.handle(context, query(EHistoryStep.Day));

    expect(result.isSuccess()).toBe(true);
    expect(result.value.asset_id).toBe(assetId);
    expect(result.value.currency).toBe('usd');
    expect(result.value.step).toBe(EHistoryStep.Day);
    expect(result.value.from.toISOString()).toBe('2026-12-30T00:00:00.000Z');
    expect(result.value.to.toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('reads raw points on the point step', async () => {
    const rows: HistoryPointRow[] = [
      { time: new Date('2026-12-30T07:00:00.000Z'), price: '9750000000000' },
      { time: new Date('2026-12-30T07:05:00.000Z'), price: '9761050000000' },
    ];
    points.mockResolvedValue(Result.success(rows));

    const result = await handler.handle(context, query(EHistoryStep.Point));

    expect(points).toHaveBeenCalledWith(
      context,
      assetId,
      result.value.from,
      result.value.to,
    );
    expect(candles).not.toHaveBeenCalled();
    expect(result.value.candles).toEqual([
      {
        time: new Date('2026-12-30T07:00:00.000Z'),
        open: '97500',
        high: '97500',
        low: '97500',
        close: '97500',
        count: 1,
      },
      {
        time: new Date('2026-12-30T07:05:00.000Z'),
        open: '97610.5',
        high: '97610.5',
        low: '97610.5',
        close: '97610.5',
        count: 1,
      },
    ]);
  });

  it('reads aggregated candles on the hour and day steps', async () => {
    const rows: HistoryCandleRow[] = [
      {
        bucket: new Date('2026-12-30T07:00:00.000Z'),
        open: '9750000000000',
        high: '9762050000000',
        low: '9748000000000',
        close: '9761000000000',
        count: '12',
      },
    ];
    candles.mockResolvedValue(Result.success(rows));

    const result = await handler.handle(context, query(EHistoryStep.Hour));

    expect(candles).toHaveBeenCalledWith(
      context,
      assetId,
      result.value.from,
      result.value.to,
      EHistoryStep.Hour,
    );
    expect(points).not.toHaveBeenCalled();
    expect(result.value.candles).toEqual([
      {
        time: new Date('2026-12-30T07:00:00.000Z'),
        open: '97500',
        high: '97620.5',
        low: '97480',
        close: '97610',
        count: 12,
      },
    ]);
  });

  it('passes the repository failure as is', async () => {
    const error = new Error('select failed');
    candles.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(context, query(EHistoryStep.Day));

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function query(step: EHistoryStep): GetAssetHistoryQuery {
  return new GetAssetHistoryQuery(
    '01890a5d-ac96-774b-bcce-b302099a8057',
    HistoryQuery.create(
      {
        step,
        from: '2026-12-30T00:00:00.000Z',
        to: '2026-12-31T00:00:00.000Z',
      },
      new Date('2026-12-31T12:00:00.000Z'),
    ).value,
  );
}

function fake<T>(methods: Partial<T>): T {
  return methods as T;
}

function createContext(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}
