import { InvestAPIClient } from '@ttech-pub/invest-rest-client';
import type { TInvestInstrumentType } from '@infrastructure/t-investments/application/t-investments.service.interface';
import { trustRussianRootCa } from '@infrastructure/t-investments/infrastructure/tls/trust-russian-root-ca';

export const T_INVEST_REST_API = Symbol('T_INVEST_REST_API');

/**
 * Методы REST-клиента T-Invest API, которые нужны сервису.
 *
 * Ответы приходят как unknown: у @ttech-pub/invest-rest-client 1.61.0 не
 * опубликованы объявления типов, поэтому их форму проверяет сервис.
 */
export type TInvestRestApi = {
  instrumentsServiceFindInstrument(request: {
    query: string;
    instrumentKind?: TInvestInstrumentType;
    apiTradeAvailableFlag?: boolean;
  }): Promise<unknown>;
  instrumentsServiceGetInstrumentBy(request: {
    idType: 'INSTRUMENT_ID_TYPE_FIGI' | 'INSTRUMENT_ID_TYPE_TICKER';
    /** Обязателен в контракте; для FIGI не используется. */
    classCode: string;
    id: string;
  }): Promise<unknown>;
  instrumentsServiceBondBy(request: {
    idType: 'INSTRUMENT_ID_TYPE_FIGI' | 'INSTRUMENT_ID_TYPE_TICKER';
    /** Обязателен в контракте; для FIGI не используется. */
    classCode: string;
    id: string;
  }): Promise<unknown>;
  marketDataServiceGetLastPrices(request: {
    figi?: string[];
    instrumentId?: string[];
  }): Promise<unknown>;
  marketDataServiceGetClosePrices(request: {
    instruments: Array<{ instrumentId: string }>;
  }): Promise<unknown>;
  usersServiceGetAccounts(request: Record<string, never>): Promise<unknown>;
  operationsServiceGetPortfolio(request: {
    accountId: string;
  }): Promise<unknown>;
  operationsServiceGetPositions(request: {
    accountId: string;
  }): Promise<unknown>;
  usersServiceGetInfo(request: Record<string, never>): Promise<unknown>;
};

/** Создаёт клиент T-Invest API и приводит его к типизированному контракту. */
export function createTInvestRestClient(options: {
  url: string;
  token: string;
}): TInvestRestApi {
  // Сайты Т-Банка подписаны корнем Минцифры: без доверия к нему запрос не пройдёт рукопожатие.
  trustRussianRootCa();
  const client = new InvestAPIClient(options);
  return (client as unknown as { restClient: TInvestRestApi }).restClient;
}
