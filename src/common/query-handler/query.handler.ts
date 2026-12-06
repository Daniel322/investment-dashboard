import type { IContext } from '@common/context/context.interface';
import type { IResult } from '@common/utils/result.interface';

export interface QueryHandler<
  TQuery = Record<string, unknown>,
  TResult = void,
> {
  handle(context: IContext, query: TQuery): Promise<IResult<TResult, Error>>;
}
