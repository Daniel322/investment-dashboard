export type PortfolioRecord = {
  id: string;
  name: string;
  /** Родительский баланс; у корня null. */
  parent_id: string | null;
  created_at: Date;
  updated_at: Date;
};
