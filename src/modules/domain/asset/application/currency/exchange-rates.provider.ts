import { Provider } from '@nestjs/common';
import { ExchangeRates } from './exchange-rates';
import { IExchangeRates } from './exchange-rates.interface';

export const exchangeRatesProvider: Provider = {
  provide: IExchangeRates,
  useExisting: ExchangeRates,
};
