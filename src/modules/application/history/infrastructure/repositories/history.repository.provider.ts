import { Provider } from '@nestjs/common';
import { HistoryRepository } from './history.repository';
import { IHistoryRepository } from './history.repository.interface';

export const historyRepositoryProvider: Provider = {
  provide: IHistoryRepository,
  useExisting: HistoryRepository,
};
