export class DeletePortfolioItemCommand {
  constructor(
    public readonly portfolioId: string,
    public readonly id: string,
  ) {}
}
