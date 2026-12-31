import { AppError } from '@common/errors/app.error';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  IPositionSource,
} from './position-source.interface';
import { PositionSources } from './position-sources';

describe('PositionSources', () => {
  const context = createContext();

  const bybit: IPositionSource = {
    name: 'bybit',
    positions: () => Promise.resolve(Result.success([])),
  };

  it('returns the source by its name', () => {
    const sources = new PositionSources([bybit]);

    expect(sources.forSource('bybit')).toBe(bybit);
    expect(sources.names).toEqual(['bybit']);
  });

  it('throws at creation when two sources share a name', () => {
    expect(() => new PositionSources([bybit, bybit])).toThrow(
      new AppError('Two position sources claim name "bybit"'),
    );
  });

  it('returns undefined for an unknown source name', async () => {
    const sources = new PositionSources([bybit]);

    expect(sources.forSource('tinvest')).toBeUndefined();
    void context;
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
