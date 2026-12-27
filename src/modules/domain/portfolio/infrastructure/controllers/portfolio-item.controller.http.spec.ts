import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Result } from '@common/utils/result';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { GetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler';
import { IGetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler.provider';
import { ListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler';
import { IListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler.provider';
import { PortfolioItemController } from './portfolio-item.controller';

const PORTFOLIO_ID = '01890a5d-ac96-774b-bcce-b302099a8057';
const ASSET_ID = '01890a5d-ac96-774b-bcce-b302099a8059';
const ITEM_ID = '01890a5d-ac96-774b-bcce-b302099a8060';

describe('PortfolioItemController over HTTP', () => {
  let createItem: jest.MockedFunction<
    CreatePortfolioItemCommandHandler['handle']
  >;
  let updateItem: jest.MockedFunction<
    UpdatePortfolioItemCommandHandler['handle']
  >;
  let deleteItem: jest.MockedFunction<
    DeletePortfolioItemCommandHandler['handle']
  >;
  let getItem: jest.MockedFunction<GetPortfolioItemQueryHandler['handle']>;
  let listItems: jest.MockedFunction<ListPortfolioItemsQueryHandler['handle']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    createItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    updateItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    deleteItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    getItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    listItems = jest.fn().mockResolvedValue(Result.success([createRecord()]));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [PortfolioItemController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        {
          provide: ICreatePortfolioItemCommandHandler,
          useValue: { handle: createItem },
        },
        {
          provide: IUpdatePortfolioItemCommandHandler,
          useValue: { handle: updateItem },
        },
        {
          provide: IDeletePortfolioItemCommandHandler,
          useValue: { handle: deleteItem },
        },
        {
          provide: IGetPortfolioItemQueryHandler,
          useValue: { handle: getItem },
        },
        {
          provide: IListPortfolioItemsQueryHandler,
          useValue: { handle: listItems },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  describe('POST /api/v1/portfolios/:portfolioId/items', () => {
    it('creates an item and responds with 201 and the record', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${PORTFOLIO_ID}/items`)
        .set('x-request-id', 'request-1')
        .send({
          assetId: ASSET_ID,
          quantity: '0.500000000000000000',
          price: '100.5',
          purchasedAt: '2024-01-15T12:00:00.000Z',
        })
        .expect(201)
        .expect(createResponse());

      expect(createItem).toHaveBeenCalledTimes(1);
      const [context, command] = createItem.mock.calls[0] ?? [];
      expect(context.requestId).toBe('request-1');
      expect(command.portfolioId).toBe(PORTFOLIO_ID);
      expect(command.quantity.toString()).toBe('0.5');
      expect(command.price?.minor).toBe(10050000000);
      expect(command.purchasedAt?.toISOString()).toBe(
        '2024-01-15T12:00:00.000Z',
      );
    });

    it('responds with 409 when the asset already exists in the portfolio', async () => {
      createItem.mockResolvedValue(
        Result.fail(new ConflictError('Asset asset-1 already exists')),
      );

      await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${PORTFOLIO_ID}/items`)
        .send({ assetId: ASSET_ID, quantity: '0.5' })
        .expect(409);
    });

    it('responds with 404 when the portfolio does not exist', async () => {
      createItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${PORTFOLIO_ID}/items`)
        .send({ assetId: ASSET_ID, quantity: '0.5' })
        .expect(404);
    });

    it.each([
      ['a non-uuid asset', { assetId: 'not-a-uuid', quantity: '0.5' }],
      ['a missing quantity', { assetId: ASSET_ID }],
      ['a non-numeric quantity', { assetId: ASSET_ID, quantity: 'abc' }],
      ['a zero quantity', { assetId: ASSET_ID, quantity: '0' }],
    ])('rejects %s with 400', async (_case, body) => {
      await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${PORTFOLIO_ID}/items`)
        .send(body)
        .expect(400);

      expect(createItem).not.toHaveBeenCalled();
    });

    it('rejects a non-uuid portfolio with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/portfolios/not-a-uuid/items')
        .send({ assetId: ASSET_ID, quantity: '0.5' })
        .expect(400);

      expect(createItem).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/portfolios/:portfolioId/items/list', () => {
    it('responds with 200 and the items of the portfolio', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/list`)
        .expect(200)
        .expect([createResponse()]);

      expect(listItems).toHaveBeenCalledTimes(1);
      expect(listItems.mock.calls[0]?.[1].portfolioId).toBe(PORTFOLIO_ID);
    });

    it('responds with 404 when the portfolio does not exist', async () => {
      listItems.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/list`)
        .expect(404);
    });

    it('does not fall into items/:id', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/list`)
        .expect(200);

      expect(getItem).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/portfolios/:portfolioId/items/:id', () => {
    it('responds with 200 and the record', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .expect(200)
        .expect(createResponse());

      expect(getItem.mock.calls[0]?.[1]).toEqual(
        expect.objectContaining({
          portfolioId: PORTFOLIO_ID,
          id: ITEM_ID,
        }),
      );
    });

    it('responds with 404 when the item does not exist', async () => {
      getItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio item missing not found')),
      );

      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .expect(404);
    });

    it('rejects a non-uuid item with 400', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}/items/not-a-uuid`)
        .expect(400);

      expect(getItem).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/v1/portfolios/:portfolioId/items/:id', () => {
    it('changes the quantity', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .send({ quantity: '2' })
        .expect(200)
        .expect(createResponse());

      const command = updateItem.mock.calls[0]?.[1];
      expect(command.portfolioId).toBe(PORTFOLIO_ID);
      expect(command.id).toBe(ITEM_ID);
      expect(command.quantity.toString()).toBe('2');
    });

    it('responds with 404 when the item does not exist', async () => {
      updateItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio item missing not found')),
      );

      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .send({ quantity: '2' })
        .expect(404);
    });

    it.each([
      ['a missing quantity', {}],
      ['a non-numeric quantity', { quantity: 'abc' }],
      ['a zero quantity', { quantity: '0' }],
    ])('rejects %s with 400', async (_case, body) => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .send(body)
        .expect(400);

      expect(updateItem).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/v1/portfolios/:portfolioId/items/:id', () => {
    it('deletes the item and responds with 204', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .expect(204);

      expect(deleteItem.mock.calls[0]?.[1]).toEqual({
        portfolioId: PORTFOLIO_ID,
        id: ITEM_ID,
      });
    });

    it('responds with 404 when the item does not exist', async () => {
      deleteItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio item missing not found')),
      );

      await request(app.getHttpServer())
        .delete(`/api/v1/portfolios/${PORTFOLIO_ID}/items/${ITEM_ID}`)
        .expect(404);
    });
  });
});

function createResponse(): Record<string, unknown> {
  return {
    id: ITEM_ID,
    portfolio_id: PORTFOLIO_ID,
    asset_id: ASSET_ID,
    quantity: '0.5',
    created_at: '2024-06-01T00:00:00.000Z',
    updated_at: '2024-06-01T00:00:00.000Z',
  };
}

function createRecord(): PortfolioItemRecord {
  return {
    id: ITEM_ID,
    portfolio_id: PORTFOLIO_ID,
    asset_id: ASSET_ID,
    quantity: '0.500000000000000000',
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
