import Decimal from 'decimal.js';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { IExchangeRates } from '@domain/asset/application/currency/exchange-rates.interface';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';
import { ListAssetsQueryHandler } from './list-assets.handler';

describe('ListAssetsQueryHandler', () => {
  const context = createContext();
  let list: jest.MockedFunction<IAssetRepository['list']>;
  let rate: jest.MockedFunction<IExchangeRates['rate']>;
  let handler: ListAssetsQueryHandler;

  beforeEach(() => {
    list = jest.fn().mockResolvedValue(Result.success([createRecord()]));
    rate = jest.fn().mockResolvedValue(Result.success(new Decimal('0.01')));
    handler = new ListAssetsQueryHandler(
      repositoryFake({ list }),
      ratesFake({ rate }),
    );
  });

  it('asks the repository for the page and the source for the rate', async () => {
    const query = new ListAssetsQuery(
      EAssetType.Crypto,
      10,
      20,
      new AssetSort(EAssetSortField.Price, true),
      ECurrency.Rub,
    );

    const result = await handler.handle(context, query);

    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith(context, {
      type: EAssetType.Crypto,
      limit: 10,
      offset: 20,
      sort: new AssetSort(EAssetSortField.Price, true),
    });
    expect(rate).toHaveBeenCalledTimes(1);
    expect(rate).toHaveBeenCalledWith(context, ECurrency.Rub);
    expect(result.isSuccess()).toBe(true);
  });

  it('converts every record into the requested currency keeping the order', async () => {
    list.mockResolvedValue(
      Result.success([
        createRecord({ id: 'asset-1', price: 10000000000 }),
        createRecord({ id: 'asset-2', price: 20000000000 }),
      ]),
    );

    const result = await handler.handle(
      context,
      new ListAssetsQuery(
        undefined,
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
        ECurrency.Rub,
      ),
    );

    expect(result.isSuccess()).toBe(true);
    // $100 по курсу 0.01 = 10000 ₽; порядок сохранён
    expect(result.value?.map((view) => view.id)).toEqual([
      'asset-1',
      'asset-2',
    ]);
    expect(result.value?.[0]?.price.toString()).toBe('10000');
    expect(result.value?.[0]?.currency).toBe(ECurrency.Rub);
    expect(result.value?.[1]?.price.toString()).toBe('20000');
  });

  it('returns the rate error without asking the repository', async () => {
    const error = new Error('Cash asset rub is not found');
    rate.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new ListAssetsQuery(
        undefined,
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
        ECurrency.Rub,
      ),
    );

    expect(list).not.toHaveBeenCalled();
    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });

  it('returns the repository error', async () => {
    const error = new Error('select failed');
    list.mockResolvedValue(Result.fail(error));

    const result = await handler.handle(
      context,
      new ListAssetsQuery(
        undefined,
        50,
        0,
        new AssetSort(EAssetSortField.Name, false),
        ECurrency.Usd,
      ),
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBe(error);
  });
});

function repositoryFake(methods: Partial<IAssetRepository>): IAssetRepository {
  return {
    save: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findBySlug: jest.fn(),
    findByName: jest.fn(),
    findByType: jest.fn(),
    list: jest.fn(),
    search: jest.fn(),
    ...methods,
  };
}

function ratesFake(methods: Partial<IExchangeRates>): IExchangeRates {
  return { rate: jest.fn(), ...methods };
}

function createRecord(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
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
