import Decimal from 'decimal.js';
import { Price } from '@common/value-objects/price';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { AssetRecord } from '@domain/asset/domain/asset.record';

/**
 * Делит долларовую цену на курс валюты: цену единицы валюты в её собственной
 * валюте это превращает в ровно 1. Деление, а не умножение на перевёрнутый
 * курс: частное выходит точным десятичным числом без экспоненты (точность
 * decimal.js — 20 значащих цифр).
 */
export function convertPrice(price: Price, rate: Decimal): Price {
  if (!rate.greaterThan(0)) {
    throw new TypeError(`Rate must be positive, got ${rate.toString()}`);
  }

  const converted = new Decimal(price.toString()).div(rate);

  return Price.fromDecimal(converted.toFixed()).value;
}

/** Запись ассета с ценой, пересчитанной в запрошенную валюту. */
export type AssetView = Omit<AssetRecord, 'price'> & {
  price: Price;
  currency: ECurrency;
};

/** Пересчитывает минорную цену записи в валюту и проставляет её код. */
export function toView(
  record: AssetRecord,
  currency: ECurrency,
  rate: Decimal,
): AssetView {
  return {
    ...record,
    price: convertPrice(Price.fromMinor(record.price), rate),
    currency,
  };
}
