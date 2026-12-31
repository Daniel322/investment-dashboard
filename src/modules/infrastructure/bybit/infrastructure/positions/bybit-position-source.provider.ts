import { Provider } from '@nestjs/common';
import { BybitPositionSource } from './bybit-position-source';

export const IBybitPositionSource = Symbol('IBybitPositionSource');

export const bybitPositionSourceProvider: Provider = {
  provide: IBybitPositionSource,
  useExisting: BybitPositionSource,
};
