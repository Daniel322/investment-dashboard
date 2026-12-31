import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { NotFoundError } from '@common/errors/not-found.error';
import { Result } from '@common/utils/result';
import { EHistoryStep } from '@application/history/application/history-step';
import {
  AssetHistory,
  GetAssetHistoryQueryHandler,
} from '@application/history/application/query-handlers/get-asset-history.handler';
import { IGetAssetHistoryQueryHandler } from '@application/history/application/query-handlers/get-asset-history.handler.provider';
import { HistoryController } from './history.controller';

describe('HistoryController over HTTP', () => {
  const ASSET_ID = '01890a5d-ac96-774b-bcce-b302099a8057';

  const history: AssetHistory = {
    asset_id: ASSET_ID,
    currency: 'usd',
    step: EHistoryStep.Hour,
    from: new Date('2026-12-30T00:00:00.000Z'),
    to: new Date('2026-12-31T00:00:00.000Z'),
    candles: [
      {
        time: new Date('2026-12-30T07:00:00.000Z'),
        open: '97500',
        high: '97620.5',
        low: '97480',
        close: '97610',
        count: 12,
      },
    ],
  };

  let handle: jest.MockedFunction<GetAssetHistoryQueryHandler['handle']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    handle = jest.fn().mockResolvedValue(Result.success(history));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [HistoryController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        { provide: IGetAssetHistoryQueryHandler, useValue: { handle } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('responds with the history of the asset', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .query({
        step: 'hour',
        from: '2026-12-30T00:00:00.000Z',
        to: '2026-12-31T00:00:00.000Z',
      })
      .expect(200)
      .expect({
        asset_id: ASSET_ID,
        currency: 'usd',
        step: 'hour',
        from: '2026-12-30T00:00:00.000Z',
        to: '2026-12-31T00:00:00.000Z',
        candles: [
          {
            time: '2026-12-30T07:00:00.000Z',
            open: '97500',
            high: '97620.5',
            low: '97480',
            close: '97610',
            count: 12,
          },
        ],
      });

    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle.mock.calls[0][1].assetId).toBe(ASSET_ID);
    expect(handle.mock.calls[0][1].history.step).toBe(EHistoryStep.Hour);
  });

  it('defaults to the last 30 days of daily candles', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .expect(200);

    const query = handle.mock.calls[0][1].history;
    expect(query.step).toBe(EHistoryStep.Day);
    expect(query.from.getTime()).toBeLessThan(query.to.getTime());
  });

  it('responds with 400 on a non-uuid asset id', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/assets/not-a-uuid/history')
      .expect(400);

    expect(handle).not.toHaveBeenCalled();
  });

  it('responds with 400 on an inverted interval', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .query({
        from: '2026-12-31T00:00:00.000Z',
        to: '2026-12-30T00:00:00.000Z',
      })
      .expect(400);

    expect(handle).not.toHaveBeenCalled();
  });

  it('responds with 400 on a too wide interval for the step', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .query({
        step: 'point',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-31T00:00:00.000Z',
      })
      .expect(400);

    expect(handle).not.toHaveBeenCalled();
  });

  it('responds with 404 when the asset does not exist', async () => {
    handle.mockResolvedValue(
      Result.fail(new NotFoundError(`Asset ${ASSET_ID} not found`)),
    );

    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .expect(404);
  });

  it('responds with 500 when the history cannot be read', async () => {
    handle.mockResolvedValue(Result.fail(new Error('select failed')));

    await request(app.getHttpServer())
      .get(`/api/v1/assets/${ASSET_ID}/history`)
      .expect(500);
  });
});
