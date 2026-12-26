export class CreatePortfolioCommand {
  constructor(
    public readonly name: string,
    public readonly parentId?: string | null,
  ) {}
}
