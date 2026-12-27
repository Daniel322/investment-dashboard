/**
 * Изменяет имя и/или положение баланса.
 *
 * У parentId три значения: undefined — родителя не трогать, null — сделать
 * корнем, строка — перенести под этот баланс.
 */
export class UpdatePortfolioCommand {
  constructor(
    public readonly id: string,
    public readonly name?: string,
    public readonly parentId?: string | null,
  ) {}
}
