import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Result } from '@common/utils/result';
import { BybitController } from './bybit.controller';
import {
  IBybitService,
  BybitPosition,
} from '@infrastructure/bybit/application/bybit.service.interface';

describe('BybitController over HTTP', () => {
  let getPositions: jest.MockedFunction<IBybitService['getPositions']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    getPositions = jest
      .fn()
      .mockResolvedValue(
        Result.success([
          { coin: 'BTC', quantity: '0.04200025' } satisfies BybitPosition,
        ]),
      );
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [BybitController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        {
          provide: IBybitService,
          useValue: {
            getPositions,
            getPrice: jest.fn(),
            getBalance: jest.fn(),
          },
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

  describe('GET /api/v1/mod/bybit/positions', () => {
    it('responds with the coin quantities as decimal strings', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/bybit/positions')
        .expect(200)
        .expect({
          positions: [{ coin: 'BTC', quantity: '0.04200025' }],
        });
    });

    it('responds with 500 when the positions cannot be loaded', async () => {
      getPositions.mockResolvedValue(Result.fail(new Error('denied')));

      await request(app.getHttpServer())
        .get('/api/v1/mod/bybit/positions')
        .expect(500);
    });
  });
});
