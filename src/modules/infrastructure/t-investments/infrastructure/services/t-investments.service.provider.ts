import { Provider } from '@nestjs/common';
import { ITInvestmentsService } from '../../application/t-investments.service.interface';
import { TInvestmentsService } from './t-investments.service';

export const tInvestmentsServiceProvider: Provider = {
  provide: ITInvestmentsService,
  useExisting: TInvestmentsService,
};
