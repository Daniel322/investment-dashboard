import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';
import {
  AssetSort,
  EAssetSortField,
} from '@domain/asset/application/queries/asset-sort';
import { parseSort } from './asset-page.dto';
import { SearchAssetsDto } from './search-assets.dto';

describe('SearchAssetsDto', () => {
  const pipe = new ValidationPipe({ transform: true });
  const query: ArgumentMetadata = {
    type: 'query',
    metatype: SearchAssetsDto,
  };

  async function parse(
    params: Record<string, string>,
  ): Promise<SearchAssetsDto> {
    return (await pipe.transform(params, query)) as SearchAssetsDto;
  }

  it('inherits the page defaults', async () => {
    const dto = await parse({ text: 'bit' });

    expect(dto).toMatchObject({
      text: 'bit',
      limit: 50,
      offset: 0,
      sort: 'name',
      currency: 'usd',
    });
    expect(parseSort(dto.sort)).toEqual(
      new AssetSort(EAssetSortField.Name, false),
    );
  });

  it('keeps the requested currency', async () => {
    const dto = await parse({ text: 'bit', currency: 'eur' });

    expect(dto.currency).toBe('eur');
  });

  it('trims the text', async () => {
    const dto = await parse({ text: '  bit  ' });

    expect(dto.text).toBe('bit');
  });

  it.each([
    ['a missing text', {}],
    ['an empty text', { text: '' }],
    ['a whitespace text', { text: '   ' }],
    ['a text longer than 100 characters', { text: 'a'.repeat(101) }],
    ['a limit above 100', { text: 'bit', limit: '101' }],
    ['a sort field outside the list', { text: 'bit', sort: 'id' }],
    ['an unknown currency', { text: 'bit', currency: 'gbp' }],
  ])('rejects %s with 400', async (_case, params) => {
    await expect(parse(params)).rejects.toThrow(BadRequestException);
  });
});
