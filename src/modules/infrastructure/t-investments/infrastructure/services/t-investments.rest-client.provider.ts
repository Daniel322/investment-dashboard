import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createTInvestRestClient,
  T_INVEST_REST_API,
} from './t-investments.rest-client';

const API_URL = 'https://invest-public-api.tbank.ru/rest';
const SANDBOX_API_URL = 'https://sandbox-invest-public-api.tbank.ru/rest';

export const tInvestRestApiProvider: Provider = {
  provide: T_INVEST_REST_API,
  useFactory: (config: ConfigService) =>
    createTInvestRestClient({
      url: config.get<boolean>('tinvest.sandbox', false)
        ? SANDBOX_API_URL
        : API_URL,
      token: config.getOrThrow<string>('tinvest.token'),
    }),
  inject: [ConfigService],
};
