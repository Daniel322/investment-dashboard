import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTInvestRestClient } from './t-investments.rest-client';

describe('createTInvestRestClient', () => {
  let server: ReturnType<typeof createServer>;
  let url: string;
  let status: number;
  let reply: string;
  let received: {
    method?: string;
    path?: string;
    authorization?: string;
    body: string;
  };

  beforeEach(async () => {
    status = 200;
    reply = '{"subject":{}}';
    received = { body: '' };
    server = createServer((request, response) => {
      request.setEncoding('utf8');
      request.on('data', (chunk: string) => {
        received.body += chunk;
      });
      request.on('end', () => {
        received = {
          ...received,
          method: request.method,
          path: request.url,
          authorization: request.headers.authorization,
        };
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(reply);
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );

    const { port } = server.address() as AddressInfo;
    url = `http://127.0.0.1:${port}/rest`;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it('sends a POST with the bearer token and returns the parsed response', async () => {
    const api = createTInvestRestClient({ url, token: 'secret' });

    await expect(api.usersServiceGetInfo({})).resolves.toEqual({ subject: {} });

    expect(received).toEqual({
      method: 'POST',
      path: '/rest/tinkoff.public.invest.api.contract.v1.UsersService/GetInfo',
      authorization: 'Bearer secret',
      body: '{}',
    });
  });

  it('sends the request body of a market data call', async () => {
    reply = '{"lastPrices":[]}';
    const api = createTInvestRestClient({ url, token: 'secret' });

    await api.marketDataServiceGetLastPrices({ instrumentId: ['BBG-SBER'] });

    expect(received.path).toBe(
      '/rest/tinkoff.public.invest.api.contract.v1.MarketDataService/GetLastPrices',
    );
    expect(JSON.parse(received.body)).toEqual({ instrumentId: ['BBG-SBER'] });
  });

  it('throws the response body on a non-2xx answer', async () => {
    status = 401;
    reply =
      '{"code":16,"message":"authentication token is missing or invalid"}';
    const api = createTInvestRestClient({ url, token: 'wrong' });

    await expect(api.usersServiceGetInfo({})).rejects.toThrow(
      new Error(
        '{"code":16,"message":"authentication token is missing or invalid"}',
      ),
    );
  });
});
