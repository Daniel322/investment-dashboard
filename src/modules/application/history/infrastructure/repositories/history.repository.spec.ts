import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { EHistoryStep } from '@application/history/application/history-step';
import { IHistoryRepository } from './history.repository.interface';
import { HISTORY_CANDLES_QUERY, HISTORY_POINTS_QUERY } from './history.queries';
import { HistoryRepository } from './history.repository';

describe('HistoryRepository', () => {
  const assetId = '01890a5d-ac96-774b-bcce-b302099a8057';
  const from = new Date('2026-12-30T00:00:00.000Z');
  const to = new Date('2026-12-31T00:00:00.000Z');

  let query: jest.MockedFunction<IDatabaseConnection['query']>;
  let repository: IHistoryRepository;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue(Result.success([]));
    repository = new HistoryRepository({
      query,
    } as unknown as IDatabaseConnection);
  });

  describe('points', () => {
    it('selects the price events of the asset with the interval bounds', async () => {
      await repository.points(context(), assetId, from, to);

      expect(query).toHaveBeenCalledWith(
        expect.anything(),
        HISTORY_POINTS_QUERY,
        [assetId, from, to],
      );
    });

    it('returns the raw rows of the connection', async () => {
      // Соединение парсит int8 глобально, поэтому цены приходят числами.
      const rows = [
        { time: new Date('2026-12-30T07:00:00.000Z'), price: 9750000000000 },
        { time: new Date('2026-12-30T07:05:00.000Z'), price: 9761000000000 },
      ];
      query.mockResolvedValue(Result.success(rows));

      const result = await repository.points(context(), assetId, from, to);

      expect(result.isSuccess()).toBe(true);
      expect(result.value).toEqual(rows);
    });

    it('passes the connection failure as is', async () => {
      const failure = Result.fail<[never, Error]>(new Error('select failed'));
      query.mockResolvedValue(failure);

      const result = await repository.points(context(), assetId, from, to);

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe('select failed');
    });
  });

  describe('candles', () => {
    it.each([
      ['hour', EHistoryStep.Hour],
      ['day', EHistoryStep.Day],
    ])('truncates %s candles by the unit from the list', async (unit, step) => {
      await repository.candles(context(), assetId, from, to, step);

      expect(query).toHaveBeenCalledWith(
        expect.anything(),
        HISTORY_CANDLES_QUERY,
        [assetId, from, to, unit],
      );
    });

    it('refuses the point step: it has no truncation unit', async () => {
      const result = await repository.candles(
        context(),
        assetId,
        from,
        to,
        EHistoryStep.Point,
      );

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe(
        'The point step is aggregated by the caller',
      );
      expect(query).not.toHaveBeenCalled();
    });

    it('passes the connection failure as is', async () => {
      query.mockResolvedValue(Result.fail(new Error('select failed')));

      const result = await repository.candles(
        context(),
        assetId,
        from,
        to,
        EHistoryStep.Day,
      );

      expect(result.isExceptional()).toBe(true);
      expect(result.exception.message).toBe('select failed');
    });
  });
});

function context(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}
