import { AppError } from '@common/errors/app.error';
import { EHistoryStep, HISTORY_STEP_LIMITS } from './history-step';
import { HistoryQuery } from './history.query';

describe('HistoryQuery', () => {
  // Фиксированное «сейчас»: 2026-12-31 12:00 UTC.
  const now = new Date('2026-12-31T12:00:00.000Z');

  it('defaults to the last 30 days with the day step', () => {
    const result = HistoryQuery.create({}, now);

    expect(result.isSuccess()).toBe(true);
    expect(result.value.step).toBe(EHistoryStep.Day);
    expect(result.value.from.toISOString()).toBe('2026-12-01T12:00:00.000Z');
    expect(result.value.to.toISOString()).toBe('2026-12-31T12:00:00.000Z');
  });

  it('keeps the requested step and interval', () => {
    const result = HistoryQuery.create(
      {
        step: EHistoryStep.Hour,
        from: '2026-12-30T00:00:00.000Z',
        to: '2026-12-30T05:00:00.000Z',
      },
      now,
    );

    expect(result.isSuccess()).toBe(true);
    expect(result.value.step).toBe(EHistoryStep.Hour);
    expect(result.value.from.toISOString()).toBe('2026-12-30T00:00:00.000Z');
    expect(result.value.to.toISOString()).toBe('2026-12-30T05:00:00.000Z');
  });

  it('rejects an unparsable date', () => {
    const result = HistoryQuery.create({ from: 'not-a-date' }, now);

    expect(result.isExceptional()).toBe(true);
    expect(result.exception.message).toBe('Invalid from date: not-a-date');
  });

  it('rejects from not earlier than to', () => {
    const equal = HistoryQuery.create(
      { from: '2026-12-30T00:00:00.000Z', to: '2026-12-30T00:00:00.000Z' },
      now,
    );
    const inverted = HistoryQuery.create(
      { from: '2026-12-31T00:00:00.000Z', to: '2026-12-30T00:00:00.000Z' },
      now,
    );

    expect(equal.isExceptional()).toBe(true);
    expect(inverted.isExceptional()).toBe(true);
    expect(inverted.exception.message).toBe('From must be earlier than to');
  });

  it.each([
    ['point', EHistoryStep.Point, '2026-12-25T00:00:00.000Z', 7],
    ['hour', EHistoryStep.Hour, '2025-12-31T00:00:00.000Z', 365],
    ['day', EHistoryStep.Day, '2016-12-31T00:00:00.000Z', 3650],
  ])('rejects %s wider than its %i day limit', (_name, step, from, days) => {
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + days + 1);

    const result = HistoryQuery.create(
      { step, from: from, to: to.toISOString() },
      now,
    );

    expect(result.isExceptional()).toBe(true);
    expect(result.exception).toBeInstanceOf(AppError);
    expect(result.exception.message).toBe(
      'Interval is wider than the step limit',
    );
  });

  it('allows an interval equal to the step limit', () => {
    const from = '2026-12-24T00:00:00.000Z';
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + HISTORY_STEP_LIMITS[EHistoryStep.Point]);

    const result = HistoryQuery.create(
      { step: EHistoryStep.Point, from, to: to.toISOString() },
      now,
    );

    expect(result.isSuccess()).toBe(true);
  });
});
