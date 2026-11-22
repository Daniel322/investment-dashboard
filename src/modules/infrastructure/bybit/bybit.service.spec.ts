import { ConfigService } from '@nestjs/config';
import { RestClientV5 } from 'bybit-api';
import { BybitService } from './bybit.service';

jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

jest.mock('bybit-api', () => ({
  RestClientV5: jest.fn(),
}));

describe('BybitService', () => {
  const RestClient = RestClientV5 as unknown as jest.Mock;
  let getQueryApiKey: jest.Mock;

  beforeEach(() => {
    getQueryApiKey = jest.fn();
    RestClient.mockImplementation(() => ({ getQueryApiKey }));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates the client with the api key from config', () => {
    new BybitService(createConfig({ testnet: true }));

    expect(RestClient).toHaveBeenCalledWith({
      key: 'api-key',
      secret: 'api-secret',
      testnet: true,
    });
  });

  it('uses the live environment when testnet is not configured', () => {
    new BybitService(createConfig());

    expect(RestClient).toHaveBeenCalledWith(
      expect.objectContaining({ testnet: false }),
    );
  });

  it('checks the api key on module init', async () => {
    getQueryApiKey.mockResolvedValue({ retCode: 0, retMsg: 'OK' });
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(getQueryApiKey).toHaveBeenCalledTimes(1);
  });

  it('fails module init when bybit rejects the api key', async () => {
    getQueryApiKey.mockResolvedValue({
      retCode: 10003,
      retMsg: 'API key is invalid.',
    });
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).rejects.toThrow(
      'Failed to connect to Bybit: API key is invalid. (10003)',
    );
  });

  it('fails module init when the request fails', async () => {
    const error = new Error('network error');
    getQueryApiKey.mockRejectedValue(error);
    const service = new BybitService(createConfig());

    await expect(service.onModuleInit()).rejects.toBe(error);
  });
});

function createConfig(
  overrides: Partial<{ testnet: boolean }> = {},
): ConfigService {
  const values: Record<string, unknown> = {
    'bybit.apiKey': 'api-key',
    'bybit.apiSecret': 'api-secret',
    'bybit.testnet': overrides.testnet,
  };

  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string, defaultValue?: unknown) => values[key] ?? defaultValue,
  } as unknown as ConfigService;
}
