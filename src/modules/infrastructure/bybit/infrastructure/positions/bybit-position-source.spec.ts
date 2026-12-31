import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';
import { BybitPositionSource } from './bybit-position-source';

describe('BybitPositionSource', () => {
  const context = createContext();
  let getPositions: jest.MockedFunction<IBybitService['getPositions']>;
  let source: BybitPositionSource;

  beforeEach(() => {
    getPositions = jest.fn().mockResolvedValue(
      Result.success([
        { coin: 'BTC', quantity: '0.5' },
        { coin: 'USDT', quantity: '1000' },
      ]),
    );
    source = new BybitPositionSource({
      getPositions,
      getPrice: jest.fn(),
      getBalance: jest.fn(),
    });
  });

  it('is named bybit', () => {
    expect(source.name).toBe('bybit');
  });

  it('maps coins into crypto position records', async () => {
    const result = await source.positions(context, null);

    expect(getPositions).toHaveBeenCalledWith(context);
    expect(result.isSuccess()).toBe(true);
    expect(result.value).toEqual([
      { name: 'BTC', slug: 'btc', type: 'crypto', quantity: '0.5' },
      { name: 'USDT', slug: 'usdt', type: 'crypto', quantity: '1000' },
    ]);
  });

  it('returns the bybit error as is', async () => {
    const error = new Error('bybit down');
    getPositions.mockResolvedValue(Result.fail(error));

    const result = await source.positions(context, null);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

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
