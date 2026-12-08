import { ConfigModuleOptions, registerAs } from '@nestjs/config';
import { z } from 'zod';

const db = registerAs('db', () => ({
  url: process.env.DB_URL,
}));

const bybit = registerAs('bybit', () => ({
  apiKey: process.env.BYBIT_API_KEY,
  apiSecret: process.env.BYBIT_API_SECRET,
  testnet: process.env.BYBIT_TESTNET === 'true',
}));

const tinvest = registerAs('tinvest', () => ({
  token: process.env.TINVEST_TOKEN,
  sandbox: process.env.TINVEST_SANDBOX === 'true',
}));

export const EnvConfig: ConfigModuleOptions = {
  isGlobal: true,
  validationSchema: z.object({
    PORT: z.coerce.number().default(3000),
    DB_URL: z.string().min(1),
    BYBIT_API_KEY: z.string().min(1),
    BYBIT_API_SECRET: z.string().min(1),
    BYBIT_TESTNET: z.enum(['true', 'false']).optional(),
    TINVEST_TOKEN: z.string().min(1),
    TINVEST_SANDBOX: z.enum(['true', 'false']).optional(),
  }),
  load: [db, bybit, tinvest],
};
