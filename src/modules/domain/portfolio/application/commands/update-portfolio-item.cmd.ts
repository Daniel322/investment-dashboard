import { Quantity } from '@common/value-objects/quantity';

/** Меняет только количество: ассет в элементе не меняется. */
export class UpdatePortfolioItemCommand {
  constructor(
    public readonly portfolioId: string,
    public readonly id: string,
    public readonly quantity: Quantity,
  ) {}
}
