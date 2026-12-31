import { InternalServerErrorException } from '@nestjs/common';
import { Context } from '@common/context/context';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { BybitController } from './bybit.controller';
import {
  BybitBalance,
  IBybitService,
} from '@infrastructure/bybit/application/bybit.service.interface';

describe('BybitController', () => {
  let getPrice: jest.MockedFunction<IBybitService['getPrice']>;
  let getBalance: jest.MockedFunction<IBybitService['getBalance']>;
  let getPositions: jest.MockedFunction<IBybitService['getPositions']>;
  let controller: BybitController;

  beforeEach(() => {
    getPrice = jest.fn();
    getBalance = jest.fn();
    getPositions = jest.fn();
    controller = new BybitController({ getPrice, getBalance, getPositions });
  });

  describe('getPrice', () => {
    it('returns the symbol price as a decimal string', async () => {
      getPrice.mockResolvedValue(
        Result.success(Price.fromMinor(9754321000000)),
      );

      const response = await controller.getPrice('BTCUSDT', 'request-1');

      expect(getPrice).toHaveBeenCalledWith(expect.any(Context), 'BTCUSDT');
      expect(getPrice.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(response.symbol).toBe('BTCUSDT');
      expect(response.price.minor).toBe(9754321000000);
      expect(JSON.stringify(response)).toContain('"price":"97543.21"');
    });

    it('responds with 500 when the price cannot be loaded', async () => {
      getPrice.mockResolvedValue(Result.fail(new Error('Ticker not found')));

      await expect(controller.getPrice('BTCUSDT')).rejects.toThrow(
        new InternalServerErrorException('Ticker not found'),
      );
    });
  });

  describe('getBalance', () => {
    it('returns the bybit balance with decimal string amounts', async () => {
      const balance = createBalance();
      getBalance.mockResolvedValue(Result.success(balance));

      const response = await controller.getBalance('request-1');

      expect(getBalance.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(response.total.minor).toBe(100000000);
      expect(JSON.stringify(response)).toContain('"total":"1"');
    });

    it('generates a request id when the header is missing', async () => {
      getBalance.mockResolvedValue(Result.success(createBalance()));

      await controller.getBalance();

      expect(getBalance.mock.calls[0]?.[0].requestId).toEqual(
        expect.any(String),
      );
    });

    it('responds with 500 when the balance cannot be loaded', async () => {
      getBalance.mockResolvedValue(Result.fail(new Error('Permission denied')));

      await expect(controller.getBalance()).rejects.toThrow(
        new InternalServerErrorException('Permission denied'),
      );
    });
  });
  describe('getPositions', () => {
    it('returns the coin quantities as decimal strings', async () => {
      getPositions.mockResolvedValue(
        Result.success([
          { coin: 'BTC', quantity: '2.25' },
          { coin: 'ETH', quantity: '2' },
        ]),
      );

      const response = await controller.getPositions('request-1');

      expect(getPositions).toHaveBeenCalledWith(expect.any(Context));
      expect(getPositions.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(JSON.stringify(response)).toContain('"quantity":"2.25"');
    });

    it('responds with 500 when the positions cannot be loaded', async () => {
      getPositions.mockResolvedValue(
        Result.fail(new Error('Permission denied')),
      );

      await expect(controller.getPositions()).rejects.toThrow(
        new InternalServerErrorException('Permission denied'),
      );
    });
  });
});

function createBalance(): BybitBalance {
  const empty = { equity: Price.fromMinor(0), coins: [] };

  return {
    currency: 'USD',
    total: Price.fromMinor(100000000),
    funding: {
      equity: Price.fromMinor(100000000),
      coins: [{ coin: 'USDT', equity: Price.fromMinor(100000000) }],
    },
    trading: empty,
    earn: empty,
    copyTrading: empty,
  };
}
