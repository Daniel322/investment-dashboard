import { Provider } from '@nestjs/common';
import { ITInvestmentsService } from '@infrastructure/t-investments/application/t-investments.service.interface';
import { TInvestmentsService } from './t-investments.service';

export const tInvestmentsServiceProvider: Provider = {
  provide: ITInvestmentsService,
  useExisting: TInvestmentsService,
};
