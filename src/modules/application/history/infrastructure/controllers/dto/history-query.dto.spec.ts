import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';
import { HistoryQueryDto } from './history-query.dto';

describe('HistoryQueryDto', () => {
  const pipe = new ValidationPipe({ transform: true });
  const query: ArgumentMetadata = { type: 'query', metatype: HistoryQueryDto };

  async function parse(
    params: Record<string, string>,
  ): Promise<HistoryQueryDto> {
    return (await pipe.transform(params, query)) as HistoryQueryDto;
  }

  it('leaves everything optional', async () => {
    const dto = await parse({});

    expect(dto.step).toBeUndefined();
    expect(dto.from).toBeUndefined();
    expect(dto.to).toBeUndefined();
  });

  it('keeps the parsed step and dates', async () => {
    const dto = await parse({
      step: 'hour',
      from: '2026-12-30T00:00:00.000Z',
      to: '2026-12-30T05:00:00.000Z',
    });

    expect(dto.step).toBe('hour');
    expect(dto.from).toBe('2026-12-30T00:00:00.000Z');
    expect(dto.to).toBe('2026-12-30T05:00:00.000Z');
  });

  it.each([
    ['an unknown step', { step: 'week' }],
    ['an empty step', { step: '' }],
    ['an unparsable from', { from: 'yesterday' }],
    ['an empty from', { from: '' }],
    ['an unparsable to', { to: 'tomorrow' }],
    ['an empty to', { to: '' }],
    ['a from without an offset', { from: '2026-12-30T05:00:00' }],
    ['a date-only from', { from: '2026-12-30' }],
    ['a to without an offset', { to: '2026-12-31T00:00:00' }],
    ['a date-only to', { to: '2026-12-31' }],
  ])('rejects %s with 400', async (_case, params) => {
    await expect(parse(params)).rejects.toThrow(BadRequestException);
  });

  it('keeps dates with an explicit offset', async () => {
    const zulu = await parse({ from: '2026-12-30T05:00:00Z' });
    const msk = await parse({ from: '2026-12-30T05:00:00+03:00' });

    expect(zulu.from).toBe('2026-12-30T05:00:00Z');
    expect(msk.from).toBe('2026-12-30T05:00:00+03:00');
  });
});
