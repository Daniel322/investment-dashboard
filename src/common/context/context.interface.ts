import { PoolClient } from 'pg';
import { Result } from '@common/utils/result';

export interface IContext {
  readonly requestId: string;
  getClient(): PoolClient | undefined;
  setClient(client: PoolClient): Result<void, Error>;
  clearClient(): Result<void, Error>;
  startSection(name: string): Result<void, Error>;
  endSection(name: string): Result<void, Error>;
}
