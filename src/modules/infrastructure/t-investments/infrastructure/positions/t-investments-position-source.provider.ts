import { Provider } from '@nestjs/common';
import { TInvestmentsPositionSource } from './t-investments-position-source';

export const ITInvestmentsPositionSource = Symbol(
  'ITInvestmentsPositionSource',
);

export const tInvestmentsPositionSourceProvider: Provider = {
  provide: ITInvestmentsPositionSource,
  useExisting: TInvestmentsPositionSource,
};
