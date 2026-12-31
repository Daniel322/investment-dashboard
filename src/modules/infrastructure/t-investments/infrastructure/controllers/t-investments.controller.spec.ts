import type { Server } from 'node:http';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import {
  ITInvestmentsService,
  TInvestmentsInstrumentShort,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter';
import { ITInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter.provider';
import { TInvestmentsController } from './t-investments.controller';

describe('TInvestmentsController over HTTP', () => {
  const sber: TInvestmentsInstrumentShort = {
    figi: 'BBG004730N88',
    ticker: 'SBER',
    name: 'Сбербанк',
    type: 'INSTRUMENT_TYPE_SHARE',
    classCode: 'TQBR',
    tradable: true,
  };

  let findInstruments: jest.MockedFunction<
    ITInvestmentsService['findInstruments']
  >;
  let getAccounts: jest.MockedFunction<ITInvestmentsService['getAccounts']>;
  let getPortfolio: jest.MockedFunction<ITInvestmentsService['getPortfolio']>;
  let getMoneyPositions: jest.MockedFunction<
    ITInvestmentsService['getMoneyPositions']
  >;
  let getPrice: jest.MockedFunction<TInvestmentsAssetPriceAdapter['getPrice']>;
  let app: INestApplication<Server>;

  beforeEach(async () => {
    findInstruments = jest.fn().mockResolvedValue(Result.success([sber]));
    getAccounts = jest.fn().mockResolvedValue(Result.success([]));
    getPortfolio = jest.fn().mockResolvedValue(Result.success([]));
    getMoneyPositions = jest.fn().mockResolvedValue(Result.success([]));
    getPrice = jest
      .fn()
      .mockResolvedValue(Result.success(Price.fromMinor(357000000)));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [TInvestmentsController],
      providers: [
        // Та же регистрация пайпа, что в AppModule.
        {
          provide: APP_PIPE,
          useValue: new ValidationPipe({ transform: true }),
        },
        {
          provide: ITInvestmentsService,
          useValue: {
            findInstruments,
            getAccounts,
            getPortfolio,
            getMoneyPositions,
          },
        },
        { provide: ITInvestmentsAssetPriceAdapter, useValue: { getPrice } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  describe('GET /api/v1/mod/t-investments/instruments/:query', () => {
    it('responds with the found instruments', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/instruments/sber')
        .set('x-request-id', 'request-1')
        .expect(200)
        .expect({ instruments: [sber] });

      expect(findInstruments).toHaveBeenCalledTimes(1);
      expect(findInstruments.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(findInstruments.mock.calls[0]?.[1]).toBe('sber');
    });

    it('responds with 500 when the search fails', async () => {
      findInstruments.mockResolvedValue(
        Result.fail(new Error('Failed to find instruments: access denied')),
      );

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/instruments/sber')
        .expect(500);
    });
  });

  describe('GET /api/v1/mod/t-investments/prices/:ticker', () => {
    it('passes the ticker and the default type to the adapter', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/sber')
        .expect(200)
        .expect({ ticker: 'SBER', type: 'stock', price: '3.57' });

      expect(getPrice).toHaveBeenCalledTimes(1);
      const [context, asset] = getPrice.mock.calls[0] ?? [];
      expect(context.requestId).toEqual(expect.any(String));
      expect(asset).toMatchObject({ slug: 'sber', type: EAssetType.Stock });
    });

    it('passes the requested type', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/gldrub?type=gold')
        .expect(200)
        .expect({ ticker: 'GLDRUB_TOM', type: 'gold', price: '3.57' });

      expect(getPrice.mock.calls[0]?.[1]).toMatchObject({
        slug: 'gldrub',
        type: EAssetType.Gold,
      });
    });

    it('passes the bond type', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/ru000a10fjs0?type=bond')
        .expect(200)
        .expect({ ticker: 'RU000A10FJS0', type: 'bond', price: '3.57' });

      expect(getPrice.mock.calls[0]?.[1]).toMatchObject({
        slug: 'ru000a10fjs0',
        type: EAssetType.Bond,
      });
    });

    it('passes the cash type', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/rub?type=cash')
        .expect(200)
        .expect({ ticker: 'RUB', type: 'cash', price: '3.57' });

      expect(getPrice.mock.calls[0]?.[1]).toMatchObject({
        slug: 'rub',
        type: EAssetType.Cash,
      });
    });

    it('rejects a type the adapter does not serve with 400', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/btc?type=crypto')
        .expect(400);

      expect(getPrice).not.toHaveBeenCalled();
    });

    it('responds with 500 when the price cannot be fetched', async () => {
      getPrice.mockResolvedValue(
        Result.fail(new Error('Instrument SBER is not found')),
      );

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/prices/sber')
        .expect(500);
    });
  });

  describe('GET /api/v1/mod/t-investments/accounts', () => {
    it('responds with the accounts', async () => {
      getAccounts.mockResolvedValue(
        Result.success([{ id: 'acc-1', name: 'Основной', type: 'TINKOFF' }]),
      );

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/accounts')
        .expect(200)
        .expect({
          accounts: [{ id: 'acc-1', name: 'Основной', type: 'TINKOFF' }],
        });
    });

    it('responds with 500 when the accounts cannot be loaded', async () => {
      getAccounts.mockResolvedValue(Result.fail(new Error('denied')));

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/accounts')
        .expect(500);
    });
  });

  describe('GET /api/v1/mod/t-investments/positions/:accountId', () => {
    it('responds with instrument and money positions', async () => {
      getPortfolio.mockResolvedValue(
        Result.success([{ figi: 'BBG004730N88', quantity: '10.5' }]),
      );
      getMoneyPositions.mockResolvedValue(
        Result.success([{ currency: 'rub', quantity: '1050.5' }]),
      );

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/positions/acc-1')
        .expect(200)
        .expect({
          instruments: [{ figi: 'BBG004730N88', quantity: '10.5' }],
          money: [{ currency: 'rub', quantity: '1050.5' }],
        });

      expect(getPortfolio).toHaveBeenCalledWith(expect.anything(), 'acc-1');
      expect(getMoneyPositions).toHaveBeenCalledWith(
        expect.anything(),
        'acc-1',
      );
    });

    it('responds with 500 when the portfolio cannot be loaded', async () => {
      getPortfolio.mockResolvedValue(Result.fail(new Error('denied')));

      await request(app.getHttpServer())
        .get('/api/v1/mod/t-investments/positions/acc-1')
        .expect(500);
    });
  });
});
