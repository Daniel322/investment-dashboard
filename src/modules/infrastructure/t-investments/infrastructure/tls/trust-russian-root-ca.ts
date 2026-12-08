import { createHash, X509Certificate } from 'node:crypto';
import * as tls from 'node:tls';
import { AppError } from '@common/errors/app.error';
import {
  RUSSIAN_TRUSTED_ROOT_CA_PEM,
  RUSSIAN_TRUSTED_ROOT_CA_SHA256,
} from './russian-trusted-root-ca';

/** Часть node:tls, которая нужна, чтобы доверять центру сертификации. */
export type CaStore = {
  getCACertificates(type: 'default'): string[];
  setDefaultCACertificates?(certificates: string[]): void;
};

/**
 * Начинает доверять корню Минцифры: добавляет его к центрам сертификации,
 * которым процесс доверяет по умолчанию.
 *
 * Остальные центры остаются на месте. Доверие распространяется на все
 * соединения процесса, а не только до Т-Банка: Node не умеет ограничивать
 * центр по домену.
 *
 * Сначала сверяется отпечаток встроенного сертификата: доверять можно только
 * подлинному корню.
 *
 * Нужен Node.js 24.5 или новее. На более старой версии функция бросает ошибку:
 * там остаётся вручную указать сертификат в NODE_EXTRA_CA_CERTS.
 */
export function trustRussianRootCa(store: CaStore = tls): void {
  const root = new X509Certificate(RUSSIAN_TRUSTED_ROOT_CA_PEM);
  const actual = createHash('sha256').update(root.raw).digest('hex');
  if (actual !== RUSSIAN_TRUSTED_ROOT_CA_SHA256) {
    throw new AppError(
      `Russian Trusted Root CA fingerprint mismatch: ${actual}`,
    );
  }

  if (store.setDefaultCACertificates === undefined) {
    throw new AppError(
      'Trusting the Russian Trusted Root CA needs Node.js 24.5 or newer; ' +
        'on older versions point NODE_EXTRA_CA_CERTS to the certificate',
    );
  }

  const current = store.getCACertificates('default');
  const expected = compact(RUSSIAN_TRUSTED_ROOT_CA_PEM);
  if (current.some((certificate) => compact(certificate) === expected)) {
    return;
  }

  store.setDefaultCACertificates([...current, RUSSIAN_TRUSTED_ROOT_CA_PEM]);
}

/** PEM без пробелов: так один сертификат узнаётся при любых переводах строк. */
function compact(certificate: string): string {
  return certificate.replace(/\s+/g, '');
}
