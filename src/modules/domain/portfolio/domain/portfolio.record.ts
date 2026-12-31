export type PortfolioPositionSource = 'bybit' | 'tinvest';

export type PortfolioRecord = {
  id: string;
  name: string;
  /** Родительский баланс; у корня null. */
  parent_id: string | null;
  /** Источник позиций: bybit или tintvest; у ручного баланса null. */
  position_source?: PortfolioPositionSource | null;
  /** Счёт приложения; у bybit и ручного баланса null. */
  account_id?: string | null;
  /** Автоматически добавлять новые записи счёта. */
  auto_add?: boolean;
  /** Автоматически удалять элементы, исчезнувшие со счёта. */
  auto_delete?: boolean;
  created_at: Date;
  updated_at: Date;
};
