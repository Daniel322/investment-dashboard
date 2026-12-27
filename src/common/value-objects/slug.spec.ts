import { AppError } from '@common/errors/app.error';
import { Slug } from './slug';

describe('Slug', () => {
  describe('create', () => {
    it.each(['btc', 'ETH', 'EtH', 'bitcoin', 'usd-account', '1inch', 'a'])(
      'accepts %j',
      (input) => {
        const slug = Slug.create(input);

        expect(slug.isSuccess()).toBe(true);
        expect(slug.value.toString()).toBe(input);
      },
    );

    it('accepts the longest slug the database can store', () => {
      expect(Slug.create('a'.repeat(100)).isSuccess()).toBe(true);
    });

    it.each([
      '',
      ' btc',
      'btc ',
      'btc_usd',
      'btc usd',
      '-btc',
      'btc-',
      'btc--usd',
      'биткоин',
      'a'.repeat(101),
    ])('rejects %j', (input) => {
      const slug = Slug.create(input);

      expect(slug.isExceptional()).toBe(true);
      expect(slug.exception).toEqual(new AppError(`Invalid slug: ${input}`));
    });
  });

  describe('fromRecord', () => {
    it('builds the slug from a valid record value', () => {
      expect(Slug.fromRecord('btc').toString()).toBe('btc');
    });

    it('throws when the record value is invalid', () => {
      expect(() => Slug.fromRecord('btc_usd')).toThrow(
        new TypeError('Invalid slug: btc_usd'),
      );
    });
  });

  describe('toTicker', () => {
    it('builds a ticker in USDT by default', () => {
      expect(Slug.fromRecord('btc').toTicker()).toBe('BTCUSDT');
    });

    it('builds the same ticker whatever the case of the slug', () => {
      expect(Slug.fromRecord('eth').toTicker()).toBe('ETHUSDT');
      expect(Slug.fromRecord('ETH').toTicker()).toBe('ETHUSDT');
    });

    it('builds a ticker in the given currency', () => {
      expect(Slug.fromRecord('btc').toTicker('usdc')).toBe('BTCUSDC');
    });
  });

  it('serializes to the plain slug', () => {
    const slug = Slug.fromRecord('btc');

    expect(slug.toString()).toBe('btc');
    expect(String(slug)).toBe('btc');
    expect(JSON.stringify({ slug })).toBe('{"slug":"btc"}');
  });
});
