import { Price } from '@common/value-objects/price';

/** Ручная установка цены актива: идентификатор и новая цена в USD. */
export class SetAssetPriceCommand {
  constructor(
    public readonly id: string,
    public readonly price: Price,
  ) {}
}
