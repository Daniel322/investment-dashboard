import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Result } from '@common/utils/result';
import { NotFoundError } from '@common/errors/not-found.error';
import { SetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { ICreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { ISetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler.provider';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';
import { ListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler';
import { IListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler.provider';
import { SearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler';
import { ISearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler.provider';
import { AssetController } from './asset.controller';

describe('AssetController over HTTP', () => {
  let createAsset: jest.MockedFunction<CreateAssetCommandHandler['handle']>;
  let setAssetPrice: jest.MockedFunction<SetAssetPriceCommandHandler['handle']>;
  let list: jest.MockedFunction<ListAssetsQueryHandler['handle']>;
  let search: jest.MockedFunction<SearchAssetsQueryHandler['handle']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    createAsset = jest.fn().mockResolvedValue(Result.success(createRecord()));
    setAssetPrice = jest.fn().mockResolvedValue(Result.success(createRecord()));
    list = jest.fn().mockResolvedValue(Result.success([createView()]));
    search = jest.fn().mockResolvedValue(Result.success([createView()]));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [AssetController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        {
          provide: ICreateAssetCommandHandler,
          useValue: { handle: createAsset },
        },
        {
          provide: ISetAssetPriceCommandHandler,
          useValue: { handle: setAssetPrice },
        },
        { provide: IListAssetsQueryHandler, useValue: { handle: list } },
        { provide: ISearchAssetsQueryHandler, useValue: { handle: search } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  describe('POST /api/v1/assets', () => {
    it('creates a bond asset by its ISIN slug', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/assets')
        .set('x-request-id', 'request-1')
        .send({
          name: 'ОФЗ 26248',
          slug: 'su26248rmfs3',
          type: 'bond',
          price: '1000',
          rate: 0,
        })
        .expect(201);

      expect(createAsset).toHaveBeenCalledTimes(1);
      const command = createAsset.mock.calls[0]?.[1];
      expect(command).toBeInstanceOf(CreateAssetCommand);
      expect(command.type).toBe(EAssetType.Bond);
      expect(command.slug.toString()).toBe('su26248rmfs3');
    });
  });

  describe('PATCH /api/v1/assets/:id/price', () => {
    it('sets the price and responds with the asset', async () => {
      await request(app.getHttpServer())
        .patch('/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price')
        .set('x-request-id', 'request-1')
        .send({ price: '12.5' })
        .expect(200)
        .expect(createResponse());

      expect(setAssetPrice).toHaveBeenCalledTimes(1);
      const [context, command] = setAssetPrice.mock.calls[0] ?? [];
      expect(context.requestId).toBe('request-1');
      expect(command.id).toBe('01890a5d-ac96-774b-bcce-b302099a8061');
      expect(command.price.minor).toBe(1250000000);
    });

    it('responds with 404 when the asset does not exist', async () => {
      setAssetPrice.mockResolvedValue(
        Result.fail(new NotFoundError('Asset missing not found')),
      );

      await request(app.getHttpServer())
        .patch('/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price')
        .send({ price: '12.5' })
        .expect(404);
    });

    it('responds with 500 when the handler fails', async () => {
      setAssetPrice.mockResolvedValue(Result.fail(new Error('event failed')));

      await request(app.getHttpServer())
        .patch('/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price')
        .send({ price: '12.5' })
        .expect(500);
    });

    it.each([
      [
        'a missing price',
        '/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price',
        {},
      ],
      ['a non-uuid id', '/api/v1/assets/not-a-uuid/price', { price: '12.5' }],
      [
        'a non-numeric price',
        '/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price',
        { price: 'abc' },
      ],
      [
        'a negative price',
        '/api/v1/assets/01890a5d-ac96-774b-bcce-b302099a8061/price',
        { price: '-1' },
      ],
    ])('rejects %s with 400', async (_case, path, body) => {
      await request(app.getHttpServer()).patch(path).send(body).expect(400);

      expect(setAssetPrice).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/assets/list', () => {
    it('responds with the first 50 assets sorted by name', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/list')
        .expect(200)
        .expect([createResponse()]);

      expect(list).toHaveBeenCalledTimes(1);
      const [context, query] = list.mock.calls[0] ?? [];
      expect(context.requestId).toEqual(expect.any(String));
      expect(query).toEqual(
        new ListAssetsQuery(
          undefined,
          50,
          0,
          new AssetSort(EAssetSortField.Name, false),
          ECurrency.Usd,
        ),
      );
    });

    it('passes the type filter, the page, the sort and the request id', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/list?type=crypto&limit=10&offset=20&sort=-price')
        .set('x-request-id', 'request-1')
        .expect(200);

      expect(list.mock.calls[0]?.[0].requestId).toBe('request-1');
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

    it('passes the requested currency', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/list?currency=rub')
        .expect(200)
        .expect([createView()]);

      expect(list.mock.calls[0]?.[1]).toEqual(
        new ListAssetsQuery(
          undefined,
          50,
          0,
          new AssetSort(EAssetSortField.Name, false),
          ECurrency.Rub,
        ),
      );
    });

    it('rejects an unknown currency with 400', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/list?currency=gbp')
        .expect(400);

      expect(list).not.toHaveBeenCalled();
    });

    it('ignores unknown query parameters', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/list?page=2')
        .expect(200);

      expect(list.mock.calls[0]?.[1]).toEqual(
        new ListAssetsQuery(
          undefined,
          50,
          0,
          new AssetSort(EAssetSortField.Name, false),
          ECurrency.Usd,
        ),
      );
    });

    it.each([
      ['an unknown type', 'type=crypto1'],
      ['a zero limit', 'limit=0'],
      ['a limit above 100', 'limit=101'],
      ['a non-numeric limit', 'limit=abc'],
      ['a negative offset', 'offset=-1'],
      ['a sort field outside the list', 'sort=id'],
    ])('rejects %s with 400', async (_case, params) => {
      await request(app.getHttpServer())
        .get(`/api/v1/assets/list?${params}`)
        .expect(400);

      expect(list).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/assets/search', () => {
    it('searches with the trimmed text and responds with the assets', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/assets/search?text=%20bit%20&limit=5&sort=-updated_at')
        .expect(200)
        .expect([createResponse()]);

      expect(search).toHaveBeenCalledTimes(1);
      expect(search.mock.calls[0]?.[1]).toEqual(
        new SearchAssetsQuery(
          'bit',
          5,
          0,
          new AssetSort(EAssetSortField.UpdatedAt, true),
          ECurrency.Usd,
        ),
      );
    });

    it('responds with an empty array when nothing is found', async () => {
      search.mockResolvedValue(Result.success([]));

      await request(app.getHttpServer())
        .get('/api/v1/assets/search?text=nothing')
        .expect(200)
        .expect([]);
    });

    it('responds with 500 when the handler fails', async () => {
      search.mockResolvedValue(Result.fail(new Error('select failed')));

      await request(app.getHttpServer())
        .get('/api/v1/assets/search?text=bit')
        .expect(500);
    });

    it.each([
      ['a missing text', ''],
      ['an empty text', 'text='],
      ['a whitespace text', 'text=%20%20'],
      ['a text longer than 100 characters', `text=${'a'.repeat(101)}`],
      ['a limit above 100', 'text=bit&limit=101'],
    ])('rejects %s with 400', async (_case, params) => {
      await request(app.getHttpServer())
        .get(`/api/v1/assets/search?${params}`)
        .expect(400);

      expect(search).not.toHaveBeenCalled();
    });
  });
});

function createResponse(): Record<string, unknown> {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: '100',
    rate: 1,
    currency: 'usd',
    created_at: '2024-06-01T00:00:00.000Z',
    updated_at: '2024-06-01T00:00:00.000Z',
  };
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

function createView(): Record<string, unknown> {
  return { ...createResponse() };
}
