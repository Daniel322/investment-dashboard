import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { PortfolioSyncController } from './portfolio-sync.controller';
import { ISyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler.provider';
import { SyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler';

describe('PortfolioSyncController over HTTP', () => {
  const PORTFOLIO_ID = '01890a5d-ac96-774b-bcce-b302099a8057';

  const report = {
    created: [{ assetId: 'asset-new', quantity: '2' }],
    updated: [],
    deleted: [],
    left: [],
    withoutAsset: [],
    failed: [],
  };

  let handle: jest.MockedFunction<SyncPortfolioCommandHandler['handle']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    handle = jest.fn().mockResolvedValue(Result.success(report));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [PortfolioSyncController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        { provide: ISyncPortfolioCommandHandler, useValue: { handle } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('responds with 200 and the sync report', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${PORTFOLIO_ID}/sync`)
      .expect(200)
      .expect(report);

    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle.mock.calls[0][1]).toEqual(
      expect.objectContaining({ portfolioId: PORTFOLIO_ID }),
    );
  });

  it('responds with 404 when the portfolio does not exist', async () => {
    handle.mockResolvedValue(
      Result.fail(new NotFoundError(`Portfolio ${PORTFOLIO_ID} not found`)),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${PORTFOLIO_ID}/sync`)
      .expect(404);
  });

  it('responds with 409 when the portfolio is not bound', async () => {
    handle.mockResolvedValue(
      Result.fail(
        new ConflictError(
          `Portfolio ${PORTFOLIO_ID} is not bound to a position source`,
        ),
      ),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${PORTFOLIO_ID}/sync`)
      .expect(409);
  });

  it('responds with 500 when the sync fails otherwise', async () => {
    handle.mockResolvedValue(Result.fail(new Error('bybit down')));

    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${PORTFOLIO_ID}/sync`)
      .expect(500);
  });

  it('responds with 400 on a non-uuid portfolio id', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/portfolios/not-a-uuid/sync')
      .expect(400);

    expect(handle).not.toHaveBeenCalled();
  });
});
