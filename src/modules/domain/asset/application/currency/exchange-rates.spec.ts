import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { ExchangeRates } from './exchange-rates';

describe('ExchangeRates', () => {
  const context = createContext();
  let findBySlug: jest.MockedFunction<IAssetRepository['findBySlug']>;
  let rates: ExchangeRates;

  beforeEach(() => {
    findBySlug = jest.fn().mockResolvedValue(Result.success([createCash()]));
    rates = new ExchangeRates(repositoryFake({ findBySlug }));
  });

  it('returns one for usd without touching the repository', async () => {
    const result = await rates.rate(context, ECurrency.Usd);

    expect(findBySlug).not.toHaveBeenCalled();
    expect(result.isSuccess()).toBe(true);
    expect(result.value?.equals(1)).toBe(true);
  });

  it('takes the rub rate from the cash asset with that slug', async () => {
    const result = await rates.rate(context, ECurrency.Rub);

    expect(findBySlug).toHaveBeenCalledWith(context, 'rub');
    expect(result.isSuccess()).toBe(true);
    expect(result.value?.toString()).toBe('0.011523');
  });

  it('fails when the cash asset is missing', async () => {
    findBySlug.mockResolvedValue(Result.success([]));

    const result = await rates.rate(context, ECurrency.Rub);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Cash asset rub is not found'),
    );
  });

  it('fails when there are several cash assets with the slug', async () => {
    findBySlug.mockResolvedValue(
      Result.success([createCash(), createCash({ id: 'asset-2' })]),
    );

    const result = await rates.rate(context, ECurrency.Rub);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('2 cash assets with slug rub'),
    );
  });

  it('fails when the cash price is not positive', async () => {
    findBySlug.mockResolvedValue(
      Result.success([createCash({ price: 0 })]),
    );

    const result = await rates.rate(context, ECurrency.Rub);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toEqual(
      new AppError('Cash asset rub has a non-positive price'),
    );
  });

  it('passes the repository error as is', async () => {
    const error = new Error('select failed');
    findBySlug.mockResolvedValue(Result.fail(error));

    const result = await rates.rate(context, ECurrency.Rub);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(
  methods: Partial<IAssetRepository>,
): IAssetRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findBySlug: jest.fn(),
    findByName: jest.fn(),
    findByType: jest.fn(),
    list: jest.fn(),
    search: jest.fn(),
    ...methods,
  } as unknown as IAssetRepository;
}

function createCash(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Рубль',
    slug: 'rub',
    type: EAssetType.Cash,
    price: 1152300,
    rate: 0,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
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
