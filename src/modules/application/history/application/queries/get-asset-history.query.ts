import { HistoryQuery } from '../history.query';

/** Запрос истории цены: идентификатор актива и разобранный интервал со шагом. */
export class GetAssetHistoryQuery {
  constructor(
    public readonly assetId: string,
    public readonly history: HistoryQuery,
  ) {}
}
