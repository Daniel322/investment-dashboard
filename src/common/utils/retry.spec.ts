import { AppError } from '@common/errors/app.error';
import { Result } from './result';
import { Retry, RetryOptions } from './retry';

type Operation = () => Promise<Result<string, Error>>;

describe('Retry', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('constructor', () => {
    it.each<[RetryOptions, string]>([
      [
        { attempts: 0 },
        'Retry attempts must be an integer of at least 1, got 0',
      ],
      [
        { attempts: 1.5 },
        'Retry attempts must be an integer of at least 1, got 1.5',
      ],
      [
        { delayMs: -1 },
        'Retry delay must be a non-negative number of milliseconds, got -1',
      ],
      [
        { delayMs: Number.POSITIVE_INFINITY },
        'Retry delay must be a non-negative number of milliseconds, got Infinity',
      ],
    ])('rejects %p', (options, message) => {
      expect(() => new Retry(options)).toThrow(new TypeError(message));
    });
  });

  describe('run', () => {
    it('returns the first success without repeating the operation', async () => {
      const retry = new Retry();
      const operation = operationReturning(Result.success('done'));

      const result = await retry.run(operation);

      expect(operation).toHaveBeenCalledTimes(1);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBe('done');
    });

    it('repeats the operation while the error is retriable', async () => {
      jest.useFakeTimers();
      const retry = new Retry({ attempts: 3, delayMs: 1000 });
      const operation = operationReturning(
        Result.fail(new AppError('first', true)),
        Result.fail(new AppError('second', true)),
        Result.success('done'),
      );

      const pending = retry.run(operation);
      await jest.advanceTimersByTimeAsync(0);
      expect(operation).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(999);
      expect(operation).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(1);
      expect(operation).toHaveBeenCalledTimes(2);

      await jest.advanceTimersByTimeAsync(1000);
      const result = await pending;

      expect(operation).toHaveBeenCalledTimes(3);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBe('done');
    });

    it('returns the last error after every attempt fails', async () => {
      jest.useFakeTimers();
      const retry = new Retry({ attempts: 3, delayMs: 1000 });
      const last = new AppError('third', true);
      const operation = operationReturning(
        Result.fail(new AppError('first', true)),
        Result.fail(new AppError('second', true)),
        Result.fail(last),
      );

      const result = await finish(retry.run(operation));

      expect(operation).toHaveBeenCalledTimes(3);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(last);
    });

    it('makes three attempts without a pause by default', async () => {
      jest.useFakeTimers();
      const retry = new Retry();
      const operation = operationReturning(
        Result.fail(new AppError('first', true)),
        Result.fail(new AppError('second', true)),
        Result.success('done'),
      );

      const result = await finish(retry.run(operation));

      expect(operation).toHaveBeenCalledTimes(3);
      expect(result.isSuccess()).toBe(true);
      expect(result.value).toBe('done');
    });

    it('does not repeat when a single attempt is allowed', async () => {
      const retry = new Retry({ attempts: 1 });
      const error = new AppError('first', true);
      const operation = operationReturning(Result.fail(error));

      const result = await retry.run(operation);

      expect(operation).toHaveBeenCalledTimes(1);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });

    it('does not repeat an error that is not retriable', async () => {
      const retry = new Retry({ attempts: 3 });
      const error = new Error('plain');
      const operation = operationReturning(Result.fail(error));

      const result = await retry.run(operation);

      expect(operation).toHaveBeenCalledTimes(1);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(error);
    });

    it('does not repeat an AppError that is not marked as retriable', async () => {
      const retry = new Retry({ attempts: 3 });
      const operation = operationReturning(Result.fail(new AppError('first')));

      const result = await retry.run(operation);

      expect(operation).toHaveBeenCalledTimes(1);
      expect(result.isExceptional()).toBe(true);
    });

    it('stops repeating as soon as the error is no longer retriable', async () => {
      const retry = new Retry({ attempts: 3 });
      const permanent = new AppError('permanent');
      const operation = operationReturning(
        Result.fail(new AppError('transient', true)),
        Result.fail(permanent),
      );

      const result = await retry.run(operation);

      expect(operation).toHaveBeenCalledTimes(2);
      expect(result.isExceptional()).toBe(true);
      expect(result.exception).toBe(permanent);
    });

    it('propagates an exception thrown by the operation', async () => {
      const retry = new Retry({ attempts: 3, delayMs: 1000 });
      const error = new TypeError('bug');
      const operation = jest.fn() as jest.MockedFunction<Operation>;
      operation.mockRejectedValue(error);

      await expect(retry.run(operation)).rejects.toBe(error);
      expect(operation).toHaveBeenCalledTimes(1);
    });
  });
});

function operationReturning(
  ...results: Array<Result<string, Error>>
): jest.MockedFunction<Operation> {
  const operation = jest.fn() as jest.MockedFunction<Operation>;
  results.forEach((result) => {
    operation.mockResolvedValueOnce(result);
  });

  return operation;
}

/** Прокручивает все запланированные паузы и ждёт завершения повтора. */
async function finish<T>(
  pending: Promise<Result<T, Error>>,
): Promise<Result<T, Error>> {
  await jest.advanceTimersByTimeAsync(0);
  await jest.runAllTimersAsync();

  return pending;
}
