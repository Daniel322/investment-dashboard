import { Quantity } from './quantity';

describe('Quantity', () => {
  describe('fromDecimal', () => {
    it('parses a decimal string', () => {
      const quantity = Quantity.fromDecimal('1.5');

      expect(quantity.isSuccess()).toBe(true);
      expect(quantity.value?.toString()).toBe('1.5');
    });

    it.each([
      ['an empty string', ''],
      ['a whitespace string', '   '],
      ['a non-numeric string', 'abc'],
      ['a partial number', '1.5.5'],
      ['an integer part above 18 digits', '1000000000000000000'],
      ['a fraction above 18 digits', '0.1000000000000000001'],
    ])('rejects %s', (_case, input) => {
      const quantity = Quantity.fromDecimal(input);

      expect(quantity.isExceptional()).toBe(true);
      expect(quantity.exception?.message).toBe(`Invalid quantity: ${input}`);
    });

    it('accepts 36 significant digits as numeric(36,18) stores them', () => {
      const quantity = Quantity.fromDecimal(
        '999999999999999999.999999999999999999',
      );

      expect(quantity.isSuccess()).toBe(true);
    });
  });

  describe('isPositive', () => {
    it('is positive for a value above zero', () => {
      expect(Quantity.fromDecimal('0.5')?.value?.isPositive()).toBe(true);
      expect(Quantity.fromDecimal('1')?.value?.isPositive()).toBe(true);
    });

    it('is not positive for zero and negatives', () => {
      expect(Quantity.fromDecimal('0')?.value?.isPositive()).toBe(false);
      expect(Quantity.fromDecimal('-1.5')?.value?.isPositive()).toBe(false);
    });
  });

  describe('minus', () => {
    it('subtracts one quantity from another', () => {
      const left = Quantity.fromDecimal('1.5')?.value;
      const right = Quantity.fromDecimal('0.5')?.value;

      expect(left?.minus(right)?.toString()).toBe('1');
    });

    it('goes negative when the subtrahend is larger', () => {
      const left = Quantity.fromDecimal('0.5')?.value;
      const right = Quantity.fromDecimal('1')?.value;

      expect(left?.minus(right)?.toString()).toBe('-0.5');
    });
  });

  describe('toString', () => {
    it.each([
      ['strips trailing zeros', '0.500000000000000000', '0.5'],
      ['strips the decimal point of an integer value', '1.000', '1'],
      ['collapses zero to a bare zero', '0.000000000000000000', '0'],
      ['keeps the sign of a negative', '-1.500', '-1.5'],
      ['keeps a plain decimal as is', '12.34', '12.34'],
    ])('%s', (_case, input, expected) => {
      expect(Quantity.fromDecimal(input)?.value?.toString()).toBe(expected);
    });

    it('never uses the exponent notation', () => {
      expect(Quantity.fromDecimal('0.000001')?.value?.toString()).toBe(
        '0.000001',
      );
    });
  });
});
