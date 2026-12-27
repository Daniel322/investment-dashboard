/** Элемент конкретного портфеля. */
export class GetPortfolioItemQuery {
  constructor(
    public readonly portfolioId: string,
    public readonly id: string,
  ) {}
}
