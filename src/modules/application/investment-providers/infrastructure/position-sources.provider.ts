import { Provider } from '@nestjs/common';
import { IBybitPositionSource } from '@infrastructure/bybit/infrastructure/positions/bybit-position-source.provider';
import { ITInvestmentsPositionSource } from '@infrastructure/t-investments/infrastructure/positions/t-investments-position-source.provider';
import {
  IPositionSources,
  PositionSource,
} from '@application/investment-providers/application/position-source.interface';
import { PositionSources } from '@application/investment-providers/application/position-sources';

/** Источники позиций, которые собираются в реестр. Новый источник добавляется здесь. */
export const positionSourcesProvider: Provider = {
  provide: IPositionSources,
  useFactory: (...sources: PositionSource[]) => new PositionSources(sources),
  inject: [IBybitPositionSource, ITInvestmentsPositionSource],
};
