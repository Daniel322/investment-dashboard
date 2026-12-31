import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { Result } from '@common/utils/result';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { ECurrency } from '@domain/asset/domain/e-currency';
import Decimal from 'decimal.js';
import { toView } from '@domain/asset/application/currency/convert-price';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { SetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler';
import { NotFoundError } from '@common/errors/not-found.error';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';
import { ListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler';
import { SearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler';
import { AssetController } from './asset.controller';
import { CreateAssetDto } from '@domain/asset/infrastructure/controllers/dto/create-asset.dto';
import { ListAssetsDto } from '@domain/asset/infrastructure/controllers/dto/list-assets.dto';
import { SearchAssetsDto } from '@domain/asset/infrastructure/controllers/dto/search-assets.dto';

describe('AssetController set asset price', () => {
  let setPrice: jest.MockedFunction<SetAssetPriceCommandHandler['handle']>;
  let controller: AssetController;

  beforeEach(() => {
    setPrice = jest.fn().mockResolvedValue(Result.success(createRecord()));
    controller = new AssetController(
      handlerStub<CreateAssetCommandHandler>(jest.fn()),
      handlerStub<SetAssetPriceCommandHandler>(setPrice),
      handlerStub<ListAssetsQueryHandler>(jest.fn()),
      handlerStub<SearchAssetsQueryHandler>(jest.fn()),
    );
  });

  it('passes the id and the parsed price to the command', async () => {
    const response = await controller.setPrice(
      'asset-1',
      { price: '12.5' },
      'request-1',
    );

    const [context, command] = setPrice.mock.calls[0] ?? [];
    expect(context?.requestId).toBe('request-1');
    expect(command.id).toBe('asset-1');
    expect(command.price.minor).toBe(1250000000);
    expect(response.price.minor).toBe(10000000000);
    expect(response.currency).toBe('usd');
  });

  it('responds with 404 when the asset is not found', async () => {
    setPrice.mockResolvedValue(
      Result.fail(new NotFoundError('Asset missing not found')),
    );

    await expect(
      controller.setPrice('asset-1', { price: '12.5' }, 'request-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('responds with 500 when the handler fails otherwise', async () => {
    setPrice.mockResolvedValue(Result.fail(new Error('event failed')));

    await expect(
      controller.setPrice('asset-1', { price: '12.5' }, 'request-1'),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it.each([
    ['a non-numeric price', { price: 'abc' }],
    ['an empty price', { price: '' }],
    ['a negative price', { price: '-1' }],
    ['a price above the 1e-8 storage limit', { price: '900000001' }],
  ])('rejects %s with 400', async (_case, body) => {
    await expect(
      controller.setPrice('asset-1', body, 'request-1'),
    ).rejects.toThrow(BadRequestException);

    expect(setPrice).not.toHaveBeenCalled();
  });
});

describe('AssetController', () => {
  let handle: jest.MockedFunction<CreateAssetCommandHandler['handle']>;
  let controller: AssetController;

  beforeEach(() => {
    handle = jest.fn().mockResolvedValue(Result.success(createRecord()));
    controller = new AssetController(
      handlerStub<CreateAssetCommandHandler>(handle),
      handlerStub<SetAssetPriceCommandHandler>(jest.fn()),
      handlerStub<ListAssetsQueryHandler>(jest.fn()),
      handlerStub<SearchAssetsQueryHandler>(jest.fn()),
    );
  });

  it('parses the price from a decimal string and returns it as a string', async () => {
    const response = await controller.create(
      createDto({ price: '100.5' }),
      'request-1',
    );

    const command = passedCommand(handle);
    expect(command.name).toBe('Bitcoin');
    expect(command.slug.toString()).toBe('bitcoin');
    expect(command.type).toBe(EAssetType.Crypto);
    expect(command.price.minor).toBe(10050000000);
    expect(command.rate).toBe(1);
    expect(handle.mock.calls[0]?.[0].requestId).toBe('request-1');
    expect(response.id).toBe('asset-1');
    expect(response.rate).toBe(1);
    expect(response.price.minor).toBe(10000000000);
    expect(response.currency).toBe('usd');
    expect(JSON.stringify(response)).toContain('"price":"100"');
  });

  it('rejects an invalid slug with 400', async () => {
    await expect(
      controller.create(createDto({ slug: 'btc usd' })),
    ).rejects.toThrow(new BadRequestException('Invalid slug: btc usd'));

    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects an invalid price string with 400', async () => {
    await expect(
      controller.create(createDto({ price: 'abc' })),
    ).rejects.toThrow(new BadRequestException('Invalid price: abc'));

    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects a negative price with 400', async () => {
    await expect(
      controller.create(createDto({ price: '-100' })),
    ).rejects.toThrow(
      new BadRequestException('Asset price cannot be negative'),
    );

    expect(handle).not.toHaveBeenCalled();
  });

  it('responds with 500 when the handler fails', async () => {
    handle.mockResolvedValue(Result.fail(new Error('save failed')));

    await expect(controller.create(createDto())).rejects.toThrow(
      new InternalServerErrorException('save failed'),
    );
  });
});

describe('AssetController list and search', () => {
  let list: jest.MockedFunction<ListAssetsQueryHandler['handle']>;
  let search: jest.MockedFunction<SearchAssetsQueryHandler['handle']>;
  let controller: AssetController;

  beforeEach(() => {
    list = jest
      .fn()
      .mockResolvedValue(
        Result.success([toView(createRecord(), ECurrency.Usd, new Decimal(1))]),
      );
    search = jest
      .fn()
      .mockResolvedValue(
        Result.success([toView(createRecord(), ECurrency.Usd, new Decimal(1))]),
      );
    controller = new AssetController(
      handlerStub<CreateAssetCommandHandler>(jest.fn()),
      handlerStub<SetAssetPriceCommandHandler>(jest.fn()),
      handlerStub<ListAssetsQueryHandler>(list),
      handlerStub<SearchAssetsQueryHandler>(search),
    );
  });

  describe('list', () => {
    it('lists the first 50 assets sorted by name', async () => {
      const response = await controller.list(listDto(), 'request-1');

      expect(list).toHaveBeenCalledTimes(1);
      const [context, query] = list.mock.calls[0] ?? [];
      expect(context.requestId).toBe('request-1');
      expect(query).toEqual(
        new ListAssetsQuery(
          undefined,
          50,
          0,
          new AssetSort(EAssetSortField.Name, false),
          ECurrency.Usd,
        ),
      );
      expect(response).toHaveLength(1);
      expect(response[0]?.id).toBe('asset-1');
      expect(response[0]?.price.minor).toBe(10000000000);
      expect(response[0]?.currency).toBe('usd');
      expect(JSON.stringify(response)).toContain('"price":"100"');
    });

    it('passes the type filter, the page and the sort to the query', async () => {
      await controller.list(
        listDto({
          type: EAssetType.Crypto,
          limit: 10,
          offset: 20,
          sort: '-price',
        }),
      );

      expect(list.mock.calls[0]?.[1]).toEqual(
        new ListAssetsQuery(
          EAssetType.Crypto,
          10,
          20,
          new AssetSort(EAssetSortField.Price, true),
          ECurrency.Usd,
        ),
      );
    });

    it('responds with 500 when the handler fails', async () => {
      list.mockResolvedValue(Result.fail(new Error('select failed')));

      await expect(controller.list(listDto())).rejects.toThrow(
        new InternalServerErrorException('select failed'),
      );
    });
  });

  describe('search', () => {
    it('searches the assets by the text', async () => {
      const response = await controller.search(searchDto({ text: 'bit' }));

      expect(search).toHaveBeenCalledTimes(1);
      const [context, query] = search.mock.calls[0] ?? [];
      expect(context.requestId).toEqual(expect.any(String));
      expect(query).toEqual(
        new SearchAssetsQuery(
          'bit',
          50,
          0,
          new AssetSort(EAssetSortField.Name, false),
          ECurrency.Usd,
        ),
      );
      expect(response).toHaveLength(1);
      expect(response[0]?.price.minor).toBe(10000000000);
      expect(response[0]?.currency).toBe('usd');
    });

    it('passes the page and the sort to the query', async () => {
      await controller.search(
        searchDto({ text: 'bit', limit: 5, offset: 10, sort: '-updated_at' }),
      );

      expect(search.mock.calls[0]?.[1]).toEqual(
        new SearchAssetsQuery(
          'bit',
          5,
          10,
          new AssetSort(EAssetSortField.UpdatedAt, true),
          ECurrency.Usd,
        ),
      );
    });

    it('responds with 500 when the handler fails', async () => {
      search.mockResolvedValue(Result.fail(new Error('select failed')));

      await expect(controller.search(searchDto())).rejects.toThrow(
        new InternalServerErrorException('select failed'),
      );
    });
  });
});

/** Заглушка обработчика: контроллеру от него нужен только handle. */
function handlerStub<T>(handle: unknown): T {
  return { handle } as unknown as T;
}

function listDto(query: Partial<ListAssetsDto> = {}): ListAssetsDto {
  return plainToInstance(ListAssetsDto, query);
}

function searchDto(query: Partial<SearchAssetsDto> = {}): SearchAssetsDto {
  return plainToInstance(SearchAssetsDto, { text: 'bit', ...query });
}

function createDto(overrides: Partial<CreateAssetDto> = {}): CreateAssetDto {
  return {
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: '100',
    rate: 1,
    ...overrides,
  };
}

function passedCommand(
  handle: jest.MockedFunction<CreateAssetCommandHandler['handle']>,
): CreateAssetCommand {
  const command = handle.mock.calls[0]?.[1];
  if (!(command instanceof CreateAssetCommand)) {
    throw new Error('Expected CreateAssetCommand to be handled');
  }

  return command;
}

function createRecord(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000000000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
