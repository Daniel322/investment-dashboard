import { z } from 'zod';
import { EnvConfig } from './config';

// Пакет @nestjs/config собран как ESM и не загружается в Jest; спеке нужны только
// зарегистрированные фабрики секций и схема.
jest.mock('@nestjs/config', () => ({
  registerAs: (token: string, factory: () => Record<string, unknown>) => ({
    token,
    factory,
  }),
}));

describe('EnvConfig', () => {
  const base = {
    DB_URL: 'postgres://database',
    BYBIT_API_KEY: 'key',
    BYBIT_API_SECRET: 'secret',
    TINVEST_TOKEN: 'token',
  };

  const schema = EnvConfig.validationSchema as z.ZodType;
  const valid = (env: Record<string, string>): boolean =>
    schema.safeParse({ ...base, ...env }).success;

  /** Секции конфигурации так, как их регистрирует registerAs. */
  const sections = EnvConfig.load as unknown as Array<{
    token: string;
    factory: () => Record<string, unknown>;
  }>;
  const section = (token: string): Record<string, unknown> | undefined =>
    sections.find((item) => item.token === token)?.factory();

  describe.each(['BYBIT_TIMEOUT_MS', 'TINVEST_TIMEOUT_MS'])('%s', (name) => {
    it('may be missing', () => {
      expect(valid({})).toBe(true);
    });

    it.each(['5000', '1', '600000'])('accepts %s', (value) => {
      expect(valid({ [name]: value })).toBe(true);
    });

    it.each(['0', '-5', '1.5', 'abc', ''])('rejects %j', (value) => {
      expect(valid({ [name]: value })).toBe(false);
    });
  });

  describe('request timeouts', () => {
    const providers: ReadonlyArray<readonly [string, string]> = [
      ['bybit', 'BYBIT_TIMEOUT_MS'],
      ['tinvest', 'TINVEST_TIMEOUT_MS'],
    ];

    afterEach(() => {
      for (const [, variable] of providers) {
        delete process.env[variable];
      }
    });

    it.each(providers)(
      '%s waits 10 seconds when the variable is missing',
      (token, variable) => {
        delete process.env[variable];

        expect(section(token)?.timeoutMs).toBe(10_000);
      },
    );

    it.each(providers)('%s takes the configured value', (token, variable) => {
      process.env[variable] = '5000';

      expect(section(token)?.timeoutMs).toBe(5000);
    });
  });
});
