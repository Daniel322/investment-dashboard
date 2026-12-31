import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { PositionSource } from './position-source.interface';
import { PositionSources } from './position-sources';

describe('PositionSources', () => {
  const bybit: PositionSource = {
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

  it('returns undefined for an unknown source name', () => {
    const sources = new PositionSources([bybit]);

    expect(sources.forSource('tinvest')).toBeUndefined();
  });
});
