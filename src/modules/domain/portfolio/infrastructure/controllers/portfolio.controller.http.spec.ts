import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Result } from '@common/utils/result';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { CreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler';
import { ICreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler';
import { IDeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler';
import { IUpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler.provider';
import { GetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler';
import { IGetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler';
import { IGetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler';
import { IListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler.provider';
import { GetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler';
import { IGetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler.provider';
import { PortfolioController } from './portfolio.controller';

const PORTFOLIO_ID = '01890a5d-ac96-774b-bcce-b302099a8057';
const PARENT_ID = '01890a5d-ac96-774b-bcce-b302099a8058';
const CHILD_ID = '01890a5d-ac96-774b-bcce-b302099a8059';

describe('PortfolioController over HTTP', () => {
  let createPortfolio: jest.MockedFunction<
    CreatePortfolioCommandHandler['handle']
  >;
  let updatePortfolio: jest.MockedFunction<
    UpdatePortfolioCommandHandler['handle']
  >;
  let deletePortfolio: jest.MockedFunction<
    DeletePortfolioCommandHandler['handle']
  >;
  let getPortfolio: jest.MockedFunction<GetPortfolioQueryHandler['handle']>;
  let listPortfolios: jest.MockedFunction<ListPortfoliosQueryHandler['handle']>;
  let getPortfolioTree: jest.MockedFunction<
    GetPortfolioTreeQueryHandler['handle']
  >;
  let getBalances: jest.MockedFunction<GetBalancesQueryHandler['handle']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    createPortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    updatePortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    deletePortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    getPortfolio = jest.fn().mockResolvedValue(Result.success(createRecord()));
    listPortfolios = jest
      .fn()
      .mockResolvedValue(Result.success([createRecord()]));
    getPortfolioTree = jest
      .fn()
      .mockResolvedValue(Result.success([treeNode(createRecord())]));
    getBalances = jest.fn().mockResolvedValue(
      Result.success({
        currency: 'usd',
        total: '5',
        unpriced_items: [],
        nodes: [treeNode(createRecord())],
      }),
    );
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [PortfolioController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        {
          provide: ICreatePortfolioCommandHandler,
          useValue: { handle: createPortfolio },
        },
        {
          provide: IUpdatePortfolioCommandHandler,
          useValue: { handle: updatePortfolio },
        },
        {
          provide: IDeletePortfolioCommandHandler,
          useValue: { handle: deletePortfolio },
        },
        {
          provide: IGetPortfolioQueryHandler,
          useValue: { handle: getPortfolio },
        },
        {
          provide: IListPortfoliosQueryHandler,
          useValue: { handle: listPortfolios },
        },
        {
          provide: IGetPortfolioTreeQueryHandler,
          useValue: { handle: getPortfolioTree },
        },
        {
          provide: IGetBalancesQueryHandler,
          useValue: { handle: getBalances },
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

  describe('POST /api/v1/portfolios', () => {
    it('creates a root portfolio and responds with 201 and the record', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/portfolios')
        .set('x-request-id', 'request-1')
        .send({ name: '  Broker  ' })
        .expect(201)
        .expect(createResponse());

      expect(createPortfolio).toHaveBeenCalledTimes(1);
      const [context, command] = createPortfolio.mock.calls[0] ?? [];
      expect(context.requestId).toBe('request-1');
      expect(command.name).toBe('Broker');
      expect(command.parentId).toBeUndefined();
    });

    it('creates a child portfolio under the given parent', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/portfolios')
        .send({ name: 'Account', parentId: PARENT_ID })
        .expect(201);

      expect(createPortfolio.mock.calls[0]?.[1].parentId).toBe(PARENT_ID);
    });

    it('responds with 404 when the parent does not exist', async () => {
      createPortfolio.mockResolvedValue(
        Result.fail(new NotFoundError('Parent portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .post('/api/v1/portfolios')
        .send({ name: 'Account', parentId: PARENT_ID })
        .expect(404);
    });

    it.each([
      ['a missing name', {}],
      ['an empty name', { name: '' }],
      ['a whitespace name', { name: '   ' }],
      ['a null name', { name: null }],
      ['a name longer than 100 characters', { name: 'a'.repeat(101) }],
      ['a non-uuid parent', { name: 'Account', parentId: 'not-a-uuid' }],
    ])('rejects %s with 400', async (_case, body) => {
      await request(app.getHttpServer())
        .post('/api/v1/portfolios')
        .send(body)
        .expect(400);

      expect(createPortfolio).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/portfolios/list', () => {
    it('responds with 200 and the flat list', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/portfolios/list')
        .expect(200)
        .expect([createResponse()]);

      expect(listPortfolios).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /api/v1/portfolios/tree', () => {
    it('responds with 200 and the roots with children', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/portfolios/tree')
        .expect(200)
        .expect([{ ...createResponse(), children: [] }]);

      expect(getPortfolioTree).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /api/v1/portfolios/:id', () => {
    it('responds with 200 and the record', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .expect(200)
        .expect(createResponse());

      expect(getPortfolio.mock.calls[0]?.[0].requestId).toEqual(
        expect.any(String),
      );
      expect(getPortfolio.mock.calls[0]?.[1].id).toBe(PORTFOLIO_ID);
    });

    it('responds with 404 when the portfolio does not exist', async () => {
      getPortfolio.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .get(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .expect(404);
    });

    it('rejects a non-uuid id with 400', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/portfolios/not-a-uuid')
        .expect(400);

      expect(getPortfolio).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/v1/portfolios/:id', () => {
    it('renames the portfolio', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({ name: 'Broker 2' })
        .expect(200)
        .expect(createResponse());

      const command = updatePortfolio.mock.calls[0]?.[1];
      expect(command.id).toBe(PORTFOLIO_ID);
      expect(command.name).toBe('Broker 2');
      expect(command.parentId).toBeUndefined();
    });

    it('moves the portfolio to the root with the null parent', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({ parentId: null })
        .expect(200);

      const command = updatePortfolio.mock.calls[0]?.[1];
      expect(command.name).toBeUndefined();
      expect(command.parentId).toBeNull();
    });

    it('responds with 404 when the portfolio does not exist', async () => {
      updatePortfolio.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({ name: 'Broker 2' })
        .expect(404);
    });

    it('rejects an empty patch with 400', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({})
        .expect(400);

      expect(updatePortfolio).not.toHaveBeenCalled();
    });

    it('rejects a null name with 400', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({ name: null })
        .expect(400);

      expect(updatePortfolio).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/portfolios/balances', () => {
    it('responds with the balances view', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/portfolios/balances')
        .expect(200)
        .expect({
          currency: 'usd',
          total: '5',
          unpriced_items: [],
          nodes: [{ ...createResponse(), children: [] }],
        });

      expect(getBalances).toHaveBeenCalledTimes(1);
    });

    it('responds with 500 when the calculation fails', async () => {
      getBalances.mockResolvedValue(Result.fail(new Error('select failed')));

      await request(app.getHttpServer())
        .get('/api/v1/portfolios/balances')
        .expect(500);
    });

    it('does not fall into portfolios/:id', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/portfolios/balances')
        .expect(200);

      expect(getPortfolio).not.toHaveBeenCalled();
    });
  });

  describe('binding and flags over HTTP', () => {
    it('binds tintvest with an account and responds with all four fields', async () => {
      updatePortfolio.mockResolvedValue(
        Result.success(
          createRecord({
            position_source: 'tinvest',
            account_id: 'account-1',
            auto_add: false,
            auto_delete: true,
          }),
        ),
      );

      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({
          positionSource: 'tinvest',
          accountId: 'account-1',
          autoAdd: false,
          autoDelete: true,
        })
        .expect(200)
        .expect({
          ...createResponse(),
          position_source: 'tinvest',
          account_id: 'account-1',
          auto_add: false,
          auto_delete: true,
        });

      expect(updatePortfolio.mock.calls[0]?.[1]).toEqual(
        expect.objectContaining({
          positionSource: 'tinvest',
          accountId: 'account-1',
          autoAdd: false,
          autoDelete: true,
        }),
      );
    });

    it('unbinds with a null source', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send({ positionSource: null })
        .expect(200);

      expect(updatePortfolio.mock.calls[0]?.[1].positionSource).toBeNull();
    });

    it.each([
      ['an account without a source', { accountId: 'account-1' }],
      ['tinvest without an account', { positionSource: 'tinvest' }],
      ['an unknown source', { positionSource: 'binance' }],
      ['bybit with an account', { positionSource: 'bybit', accountId: 'acc' }],
      ['a string autoAdd', { autoAdd: 'yes' }],
      ['a string autoDelete', { autoDelete: 'no' }],
    ])('rejects %s with 400', async (_case, body) => {
      await request(app.getHttpServer())
        .patch(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .send(body)
        .expect(400);

      expect(updatePortfolio).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/v1/portfolios/:id', () => {
    it('deletes the leaf portfolio and responds with 204', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/portfolios/${CHILD_ID}`)
        .expect(204);

      expect(deletePortfolio.mock.calls[0]?.[1]).toEqual({
        id: CHILD_ID,
      });
    });

    it('responds with 409 when the portfolio has children', async () => {
      deletePortfolio.mockResolvedValue(
        Result.fail(
          new ConflictError('Cannot delete a portfolio with children'),
        ),
      );

      await request(app.getHttpServer())
        .delete(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .expect(409);
    });

    it('responds with 404 when the portfolio does not exist', async () => {
      deletePortfolio.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await request(app.getHttpServer())
        .delete(`/api/v1/portfolios/${PORTFOLIO_ID}`)
        .expect(404);
    });
  });
});

function createResponse(): Record<string, unknown> {
  return {
    id: PORTFOLIO_ID,
    name: 'Broker',
    parent_id: null,
    position_source: null,
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: '2024-06-01T00:00:00.000Z',
    updated_at: '2024-06-01T00:00:00.000Z',
  };
}

function createRecord(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: PORTFOLIO_ID,
    name: 'Broker',
    parent_id: null,
    position_source: null,
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}

function treeNode(record: PortfolioRecord): Record<string, unknown> {
  return { ...record, children: [] };
}
