import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { parseSort } from './asset-page.dto';
import { ListAssetsDto } from './list-assets.dto';

describe('ListAssetsDto', () => {
  const pipe = new ValidationPipe({ transform: true });
  const query: ArgumentMetadata = { type: 'query', metatype: ListAssetsDto };

  async function parse(params: Record<string, string>): Promise<ListAssetsDto> {
    return (await pipe.transform(params, query)) as ListAssetsDto;
  }

  it('defaults to the first 50 assets sorted by name', async () => {
    const dto = await parse({});

    expect(dto).toMatchObject({ limit: 50, offset: 0, sort: 'name' });
    expect(parseSort(dto.sort)).toEqual(
      new AssetSort(EAssetSortField.Name, false),
    );
    expect(dto.type).toBeUndefined();
    expect(dto.currency).toBe('usd');
  });

  it('keeps the requested currency', async () => {
    const dto = await parse({ currency: 'rub' });

    expect(dto.currency).toBe('rub');
  });

  it('converts limit and offset to numbers and keeps the type', async () => {
    const dto = await parse({
      type: 'crypto',
      limit: '10',
      offset: '20',
      sort: '-price',
    });

    expect(dto).toMatchObject({
      type: EAssetType.Crypto,
      limit: 10,
      offset: 20,
      sort: '-price',
    });
  });

  it('parses the sort field with the direction of the minus', async () => {
    const ascending = await parse({ sort: 'updated_at' });
    const descending = await parse({ sort: '-price' });

    expect(parseSort(ascending.sort)).toEqual(
      new AssetSort(EAssetSortField.UpdatedAt, false),
    );
    expect(parseSort(descending.sort)).toEqual(
      new AssetSort(EAssetSortField.Price, true),
    );
  });

  it('refuses to parse a sort value outside the list', () => {
    expect(() => parseSort('id')).toThrow(TypeError);
  });

  it.each([
    ['an unknown type', { type: 'crypto1' }],
    ['an empty type', { type: '' }],
    ['an unknown currency', { currency: 'gbp' }],
    ['an empty currency', { currency: '' }],
    ['a zero limit', { limit: '0' }],
    ['a limit above 100', { limit: '101' }],
    ['a fractional limit', { limit: '1.5' }],
    ['a non-numeric limit', { limit: 'abc' }],
    ['a negative offset', { offset: '-1' }],
    ['a sort field outside the list', { sort: 'id' }],
    ['an empty sort', { sort: '' }],
  ])('rejects %s with 400', async (_case, params) => {
    await expect(parse(params)).rejects.toThrow(BadRequestException);
  });
});
