import Decimal from 'decimal.js';
import { Price } from '@common/value-objects/price';

/**
 * Делит долларовую цену на курс валюты: цену единицы валюты в её собственной
 * валюте это превращает в ровно 1. Деление, а не умножение на перевёрнутый
 * курс: частное выходит точным десятичным числом без экспоненты.
 */
export function convertPrice(price: Price, rate: Decimal): Price {
  const converted = new Decimal(price.toString()).div(rate);

  return Price.fromDecimal(converted.toFixed()).value;
}
