import { ConfigModuleOptions, registerAs } from '@nestjs/config';
import { z } from 'zod';

/** Таймаут одного запроса к провайдеру в миллисекундах, если переменная не задана. */
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

/** Таймаут из окружения. Переменная необязательна, её значение проверяет схема. */
function requestTimeoutMs(value: string | undefined): number {
  return value === undefined ? DEFAULT_REQUEST_TIMEOUT_MS : Number(value);
}

/** Необязательный таймаут в миллисекундах: целое число больше нуля. */
const timeoutMs = z.coerce.number().int().positive().optional();

const db = registerAs('db', () => ({
  url: process.env.DB_URL,
}));

const bybit = registerAs('bybit', () => ({
  apiKey: process.env.BYBIT_API_KEY,
  apiSecret: process.env.BYBIT_API_SECRET,
  testnet: process.env.BYBIT_TESTNET === 'true',
  /** Таймаут одного запроса в миллисекундах, BYBIT_TIMEOUT_MS. */
  timeoutMs: requestTimeoutMs(process.env.BYBIT_TIMEOUT_MS),
}));

const tinvest = registerAs('tinvest', () => ({
  token: process.env.TINVEST_TOKEN,
  sandbox: process.env.TINVEST_SANDBOX === 'true',
  /** Таймаут одного запроса в миллисекундах, TINVEST_TIMEOUT_MS. */
  timeoutMs: requestTimeoutMs(process.env.TINVEST_TIMEOUT_MS),
}));

export const EnvConfig: ConfigModuleOptions = {
  isGlobal: true,
  validationSchema: z.object({
    PORT: z.coerce.number().default(3000),
    DB_URL: z.string().min(1),
    BYBIT_API_KEY: z.string().min(1),
    BYBIT_API_SECRET: z.string().min(1),
    BYBIT_TESTNET: z.enum(['true', 'false']).optional(),
    BYBIT_TIMEOUT_MS: timeoutMs,
    TINVEST_TOKEN: z.string().min(1),
    TINVEST_SANDBOX: z.enum(['true', 'false']).optional(),
    TINVEST_TIMEOUT_MS: timeoutMs,
  }),
  load: [db, bybit, tinvest],
};
