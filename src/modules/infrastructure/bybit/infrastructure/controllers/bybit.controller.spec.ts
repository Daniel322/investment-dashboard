import { InternalServerErrorException } from '@nestjs/common';
import { Context } from '@common/context/context';
import { Result } from '@common/utils/result';
import { BybitController } from './bybit.controller';
import {
  BybitBalance,
  IBybitService,
} from '../../application/bybit.service.interface';

describe('BybitController', () => {
  let getPrice: jest.MockedFunction<IBybitService['getPrice']>;
  let getBalance: jest.MockedFunction<IBybitService['getBalance']>;
  let controller: BybitController;

  beforeEach(() => {
    getPrice = jest.fn();
    getBalance = jest.fn();
    controller = new BybitController({ getPrice, getBalance });
  });

  describe('getPrice', () => {
    it('returns the symbol price', async () => {
      getPrice.mockResolvedValue(Result.success(97543.21));

      const response = await controller.getPrice('BTCUSDT', 'request-1');

      expect(getPrice).toHaveBeenCalledWith(expect.any(Context), 'BTCUSDT');
      expect(getPrice.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(response).toEqual({ symbol: 'BTCUSDT', price: 97543.21 });
    });

    it('responds with 500 when the price cannot be loaded', async () => {
      getPrice.mockResolvedValue(Result.fail(new Error('Ticker not found')));

      await expect(controller.getPrice('BTCUSDT')).rejects.toThrow(
        new InternalServerErrorException('Ticker not found'),
      );
    });
  });

  describe('getBalance', () => {
    it('returns the bybit balance', async () => {
      const balance = createBalance();
      getBalance.mockResolvedValue(Result.success(balance));

      const response = await controller.getBalance('request-1');

      expect(getBalance.mock.calls[0]?.[0].requestId).toBe('request-1');
      expect(response).toEqual(balance);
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
});

function createBalance(): BybitBalance {
  const empty = { equity: 0, coins: [] };

  return {
    currency: 'USD',
    total: 100,
    funding: { equity: 100, coins: [{ coin: 'USDT', equity: 100 }] },
    trading: empty,
    earn: empty,
    copyTrading: empty,
  };
}
