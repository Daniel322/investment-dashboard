import { PoolClient } from 'pg';
import { IContext } from './context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';

type Section = {
  start: Date;
  end?: Date;
  duration?: number;
};

export class Context implements IContext {
  public readonly requestId: string;
  private client?: PoolClient;
  private _sections: Map<string, Section>;

  constructor(requestId: string) {
    this.requestId = requestId;
    this._sections = new Map();
  }

  public getClient(): PoolClient | undefined {
    return this.client;
  }

  public setClient(client: PoolClient): Result<void, Error> {
    if (this.client) {
      return Result.fail(
        new AppError(`Transaction already started (${this.requestId})`),
      );
    }

    this.client = client;
    return Result.success();
  }

  public get sections(): Map<string, Section> {
    return this._sections;
  }

  public startSection(name: string): Result<void, Error> {
    if (this._sections.has(name)) {
      return Result.fail(new AppError(`Section ${name} already started`));
    }

    this._sections.set(name, {
      start: new Date(),
    });

    return Result.success();
  }

  public endSection(name: string): Result<void, Error> {
    if (!this._sections.has(name)) {
      return Result.fail(new AppError(`Section ${name} not found`));
    }

    const section = this._sections.get(name)!;
    section.end = new Date();
    section.duration = section.end.getTime() - section.start.getTime();
    return Result.success();
  }

  public clearClient(): Result<void, Error> {
    this.client = undefined;
    return Result.success();
  }
}
