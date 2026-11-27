import { Provider } from '@nestjs/common';
import { BybitService } from './bybit.service';
import { IBybitService } from '../../application/bybit.service.interface';

export const bybitServiceProvider: Provider = {
  provide: IBybitService,
  useExisting: BybitService,
};
