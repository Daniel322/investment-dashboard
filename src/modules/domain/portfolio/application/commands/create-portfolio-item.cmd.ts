import { Price } from '@common/value-objects/price';
import { Quantity } from '@common/value-objects/quantity';

export class CreatePortfolioItemCommand {
  constructor(
    public readonly portfolioId: string,
    public readonly assetId: string,
    public readonly quantity: Quantity,
    public readonly price?: Price,
    public readonly purchasedAt?: Date,
  ) {}
}
