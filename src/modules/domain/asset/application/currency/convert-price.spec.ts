import Decimal from 'decimal.js';
import { Price } from '@common/value-objects/price';
import { convertPrice } from './convert-price';

describe('convertPrice', () => {
  it('makes a cash price exactly one in its own currency', () => {
    const price = Price.fromDecimal('0.011523').value;
    const rate = new Decimal('0.011523');

    const result = convertPrice(price, rate);

    expect(result.toString()).toBe('1');
  });

  it('divides the dollar price by the rate', () => {
    const price = Price.fromDecimal('97543.21').value;
    const rate = new Decimal('86.78');

    const result = convertPrice(price, rate);

    expect(result.toString()).toBe('1124.0286932472920028');
  });

  it('never uses the exponent notation', () => {
    const price = Price.fromDecimal('0.00001234').value;
    const rate = new Decimal('0.000001');

    const result = convertPrice(price, rate);

    expect(result.toString()).not.toContain('e');
    expect(result.toString()).toBe('12.34');
  });

  it('avoids floating point artifacts', () => {
    const price = Price.fromDecimal('0.1').value;
    const rate = new Decimal('0.3');

    const result = convertPrice(price, rate);

    expect(result.toString()).toBe('0.33333333333333333333');
  });

  it('throws on a zero or negative rate', () => {
    const price = Price.fromDecimal('100').value;

    expect(() => convertPrice(price, new Decimal(0))).toThrow(TypeError);
    expect(() => convertPrice(price, new Decimal('-1'))).toThrow(TypeError);
  });
});
