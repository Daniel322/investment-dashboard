/** Поля ассета, по которым можно отсортировать выдачу list и search. */
export enum EAssetSortField {
  Name = 'name',
  Price = 'price',
  Rate = 'rate',
  CreatedAt = 'created_at',
  UpdatedAt = 'updated_at',
}

/** Порядок выдачи: одно поле и направление. */
export class AssetSort {
  constructor(
    public readonly field: EAssetSortField,
    public readonly descending: boolean,
  ) {}
}
