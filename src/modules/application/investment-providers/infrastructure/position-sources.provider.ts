import { Provider } from '@nestjs/common';
import { BybitPositionSource } from '@infrastructure/bybit/infrastructure/positions/bybit-position-source';
import { TInvestmentsPositionSource } from '@infrastructure/t-investments/infrastructure/positions/t-investments-position-source';
import { IPositionSources } from '@application/investment-providers/application/position-source.interface';
import { PositionSources } from '@application/investment-providers/application/position-sources';

/** Источники позиций, которые собираются в реестр. Новый источник добавляется здесь. */
export const positionSourcesProvider: Provider = {
  provide: IPositionSources,
  useFactory: (...sources) => new PositionSources(sources),
  inject: [BybitPositionSource, TInvestmentsPositionSource],
};
