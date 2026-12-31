import { Provider } from '@nestjs/common';
import { GetBalancesQueryHandler } from './get-balances.handler';

export const IGetBalancesQueryHandler = Symbol('IGetBalancesQueryHandler');

export const getBalancesQueryHandlerProvider: Provider = {
  provide: IGetBalancesQueryHandler,
  useExisting: GetBalancesQueryHandler,
};
