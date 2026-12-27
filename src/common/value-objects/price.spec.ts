import { AppError } from '@common/errors/app.error';
import { Price } from './price';

describe('Price', () => {
  describe('fromDecimal', () => {
    it('parses a decimal dollar string', () => {
      const result = Price.fromDecimal('97543.21');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(9754321);
      expect(result.value.toString()).toBe('97543.21');
    });

    it('parses an integer dollar string', () => {
      const result = Price.fromDecimal('100');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(10000);
      expect(result.value.toString()).toBe('100');
    });

    it('parses a negative amount', () => {
      const result = Price.fromDecimal('-5.5');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(-550);
      expect(result.value.isNegative()).toBe(true);
    });

    it('keeps sub-cent precision until minor rounds it half-up', () => {
      expect(Price.fromDecimal('97543.215').value.minor).toBe(9754322);
      expect(Price.fromDecimal('97543.214').value.minor).toBe(9754321);
    });

    it('renders a sub-cent price without exponent notation', () => {
      const result = Price.fromDecimal('0.0000001');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.toString()).toBe('0.0000001');
      expect(result.value.minor).toBe(0);
    });

    it('trims surrounding whitespace', () => {
      const result = Price.fromDecimal(' 97543.21 ');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(9754321);
    });

    it('rejects non-numeric strings', () => {
      for (const input of ['abc', '1.2.3', '', '  ', '1,5']) {
        const result = Price.fromDecimal(input);

        expect(result.isExceptional()).toBe(true);
        expect(result.exception).toEqual(
          new AppError(`Invalid price: ${input}`),
        );
      }
    });

    it('rejects non-finite numbers', () => {
      for (const input of ['NaN', 'Infinity', '-Infinity']) {
        const result = Price.fromDecimal(input);

        expect(result.isExceptional()).toBe(true);
        expect(result.exception).toEqual(
          new AppError(`Invalid price: ${input}`),
        );
      }
    });
  });

  describe('fromMinor', () => {
    it('builds a price from cents', () => {
      const price = Price.fromMinor(9754321);

      expect(price.minor).toBe(9754321);
      expect(price.toString()).toBe('97543.21');
    });

    it('builds zero', () => {
      const price = Price.fromMinor(0);

      expect(price.toString()).toBe('0');
      expect(price.isNegative()).toBe(false);
    });

    it('builds a negative price from negative cents', () => {
      expect(Price.fromMinor(-550).toString()).toBe('-5.5');
    });

    it('throws on a non-integer minor value', () => {
      expect(() => Price.fromMinor(1.5)).toThrow(TypeError);
    });

    it('throws on an unsafe integer', () => {
      expect(() => Price.fromMinor(Number.MAX_SAFE_INTEGER + 1)).toThrow(
        TypeError,
      );
    });
  });

  describe('plus', () => {
    it('adds prices exactly', () => {
      const sum = Price.fromMinor(10).plus(Price.fromMinor(20));

      expect(sum.minor).toBe(30);
    });

    it('avoids floating point artifacts', () => {
      const sum = Price.fromDecimal('0.1').value.plus(
        Price.fromDecimal('0.2').value,
      );

      expect(sum.minor).toBe(30);
      expect(sum.toString()).toBe('0.3');
    });
  });

  describe('serialization', () => {
    it('serializes to a decimal string', () => {
      expect(JSON.stringify(Price.fromMinor(97543))).toBe('"975.43"');
    });
  });
});
