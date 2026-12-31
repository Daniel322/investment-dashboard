import { AppError } from '@common/errors/app.error';
import { Price } from './price';
import { Quantity } from './quantity';

describe('Price', () => {
  describe('fromDecimal', () => {
    it('parses a decimal dollar string', () => {
      const result = Price.fromDecimal('97543.21');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(9754321000000);
      expect(result.value.toString()).toBe('97543.21');
    });

    it('parses an integer dollar string', () => {
      const result = Price.fromDecimal('100');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(10000000000);
      expect(result.value.toString()).toBe('100');
    });

    it('parses a negative amount', () => {
      const result = Price.fromDecimal('-5.5');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(-550000000);
      expect(result.value.isNegative()).toBe(true);
    });

    it('stores eight decimal places exactly', () => {
      expect(Price.fromDecimal('0.011523').value.minor).toBe(1152300);
      expect(Price.fromDecimal('97543.21512345').value.minor).toBe(
        9754321512345,
      );
    });

    it('rounds the ninth decimal half-up into the eighth', () => {
      expect(Price.fromDecimal('0.000000005').value.minor).toBe(1);
      expect(Price.fromDecimal('0.000000004').value.minor).toBe(0);
    });

    it('does not turn a cheap token price into zero', () => {
      const result = Price.fromDecimal('0.00001234');

      expect(result.value.minor).toBe(1234);
      expect(result.value.toString()).toBe('0.00001234');
    });

    it('renders a sub-cent price without exponent notation', () => {
      const result = Price.fromDecimal('0.0000001');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.toString()).toBe('0.0000001');
      expect(result.value.minor).toBe(10);
    });

    it('trims surrounding whitespace', () => {
      const result = Price.fromDecimal(' 97543.21 ');

      expect(result.isSuccess()).toBe(true);
      expect(result.value.minor).toBe(9754321000000);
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

  describe('minor', () => {
    it('throws when the value does not fit a safe integer', () => {
      // 900 000 001 $ × 1e8 — за пределами Number.MAX_SAFE_INTEGER
      const price = Price.fromDecimal('900000001').value;

      expect(() => price.minor).toThrow(TypeError);
    });

    it('keeps the largest safe price', () => {
      // ~90 млн $ — предел из карточки
      const price = Price.fromDecimal('90000000').value;

      expect(price.minor).toBe(9000000000000000);
    });
  });

  describe('fromMinor', () => {
    it('builds a price from 1e-8 USD units', () => {
      const price = Price.fromMinor(9754321000000);

      expect(price.minor).toBe(9754321000000);
      expect(price.toString()).toBe('97543.21');
    });

    it('builds zero', () => {
      const price = Price.fromMinor(0);

      expect(price.toString()).toBe('0');
      expect(price.isNegative()).toBe(false);
    });

    it('builds a negative price from negative units', () => {
      expect(Price.fromMinor(-550000000).toString()).toBe('-5.5');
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

  describe('times', () => {
    it('multiplies by a quantity exactly', () => {
      const price = Price.fromDecimal('3.57').value;
      const quantity = Quantity.fromDecimal('0.5').value;

      const result = price.times(quantity);

      expect(result.toString()).toBe('1.785');
    });

    it('multiplies an integer price by an integer quantity', () => {
      const price = Price.fromDecimal('100').value;
      const quantity = Quantity.fromDecimal('4').value;

      expect(price.times(quantity).toString()).toBe('400');
    });

    it('rounds the product to 1e-8 half-up', () => {
      const price = Price.fromDecimal('100').value;
      // 100 × 0.123456789012345678 = 12.3456789012345678 → 12.34567890
      const quantity = Quantity.fromDecimal('0.123456789012345678').value;

      expect(price.times(quantity).toString()).toBe('12.3456789');
    });

    it('keeps a tiny product above zero', () => {
      const price = Price.fromDecimal('0.00001234').value;
      const quantity = Quantity.fromDecimal('1').value;

      expect(price.times(quantity).toString()).toBe('0.00001234');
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

      expect(sum.minor).toBe(30000000);
      expect(sum.toString()).toBe('0.3');
    });
  });

  describe('serialization', () => {
    it('serializes to a decimal string', () => {
      expect(JSON.stringify(Price.fromMinor(9754321000000))).toBe('"97543.21"');
    });
  });
});
