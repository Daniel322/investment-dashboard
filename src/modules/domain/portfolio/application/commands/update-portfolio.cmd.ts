/** Источник позиций баланса. */
export type PortfolioPositionSource = 'bybit' | 'tinvest';

/**
 * Изменяет имя, положение, привязку к счёту и флаги автосинхронизации.
 *
 * У parentId три значения: undefined — родителя не трогать, null — сделать
 * корнем, строка — перенести под этот баланс.
 *
 * Привязка: positionSource undefined — не трогать, null — отвязать,
 * 'bybit'/'tinvest' — привязать (для tintvest нужен accountId). Флаги
 * undefined — не трогать.
 */
export class UpdatePortfolioCommand {
  constructor(
    public readonly id: string,
    public readonly name?: string,
    public readonly parentId?: string | null,
    public readonly positionSource?: PortfolioPositionSource | null,
    public readonly accountId?: string | null,
    public readonly autoAdd?: boolean,
    public readonly autoDelete?: boolean,
  ) {}

  /** Ни одного поля привязки не передано. */
  public get positionFieldsAbsent(): boolean {
    return (
      this.positionSource === undefined &&
      this.accountId === undefined &&
      this.autoAdd === undefined &&
      this.autoDelete === undefined
    );
  }

  /** Запрос привязки: передан positionSource (включая явную отвязку null). */
  public get isBindingRequest(): boolean {
    return this.positionSource !== undefined;
  }

  /** Переданы только поля привязки, без имени и родителя. */
  public get isBindingOnly(): boolean {
    return this.name === undefined && this.parentId === undefined;
  }
}
