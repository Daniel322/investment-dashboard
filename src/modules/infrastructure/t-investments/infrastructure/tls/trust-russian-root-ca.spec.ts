import { createHash, X509Certificate } from 'node:crypto';
import * as tls from 'node:tls';
import { AppError } from '@common/errors/app.error';
import {
  RUSSIAN_TRUSTED_ROOT_CA_PEM,
  RUSSIAN_TRUSTED_ROOT_CA_SHA256,
} from './russian-trusted-root-ca';
import { CaStore, trustRussianRootCa } from './trust-russian-root-ca';

/** Отпечаток, опубликованный на Госуслугах: D2:6D:2D:02…:8E:CF:31. */
const PUBLISHED_SHA256 =
  'd26d2d0231b7c39f92cc738512ba54103519e4405d68b5bd703e9788ca8ecf31';

describe('trustRussianRootCa', () => {
  describe('the embedded certificate', () => {
    const root = new X509Certificate(RUSSIAN_TRUSTED_ROOT_CA_PEM);

    it('is the official Russian Trusted Root CA', () => {
      expect(createHash('sha256').update(root.raw).digest('hex')).toBe(
        PUBLISHED_SHA256,
      );
      expect(RUSSIAN_TRUSTED_ROOT_CA_SHA256).toBe(PUBLISHED_SHA256);
      expect(root.subject).toContain('CN=Russian Trusted Root CA');
      expect(root.issuer).toBe(root.subject);
      expect(root.ca).toBe(true);
    });

    it('is the root that signs the T-Bank sites', () => {
      // Корень действует с 1 марта 2022 года по 27 февраля 2032-го.
      expect(root.validFrom).toBe('Mar  1 21:04:15 2022 GMT');
      expect(root.validTo).toBe('Feb 27 21:04:15 2032 GMT');
    });
  });

  describe('with a certificate store', () => {
    let getCACertificates: jest.MockedFunction<CaStore['getCACertificates']>;
    let setDefaultCACertificates: jest.MockedFunction<
      (certificates: string[]) => void
    >;
    let store: CaStore;

    beforeEach(() => {
      getCACertificates = jest.fn<string[], ['default']>(() => [
        'mozilla-a',
        'mozilla-b',
      ]);
      setDefaultCACertificates = jest.fn();
      store = { getCACertificates, setDefaultCACertificates };
    });

    it('adds the root to the certificates the process already trusts', () => {
      trustRussianRootCa(store);

      expect(setDefaultCACertificates).toHaveBeenCalledTimes(1);
      expect(setDefaultCACertificates).toHaveBeenCalledWith([
        'mozilla-a',
        'mozilla-b',
        RUSSIAN_TRUSTED_ROOT_CA_PEM,
      ]);
    });

    it('does not add the root twice', () => {
      setDefaultCACertificates.mockImplementation((certificates) => {
        getCACertificates.mockReturnValue(certificates);
      });

      trustRussianRootCa(store);
      trustRussianRootCa(store);

      expect(setDefaultCACertificates).toHaveBeenCalledTimes(1);
    });

    it('leaves the store alone when the root is trusted already, whatever its line breaks', () => {
      getCACertificates.mockReturnValue([
        RUSSIAN_TRUSTED_ROOT_CA_PEM.replace(/\n/g, '\r\n'),
      ]);

      trustRussianRootCa(store);

      expect(setDefaultCACertificates).not.toHaveBeenCalled();
    });

    it('fails with a hint when Node cannot set the certificates', () => {
      expect(() => trustRussianRootCa({ getCACertificates })).toThrow(
        new AppError(
          'Trusting the Russian Trusted Root CA needs Node.js 24.5 or newer; ' +
            'on older versions point NODE_EXTRA_CA_CERTS to the certificate',
        ),
      );
      expect(getCACertificates).not.toHaveBeenCalled();
    });

    it('refuses a certificate whose fingerprint does not match', () => {
      const foreign = tls.getCACertificates('bundled')[0] ?? '';
      const fingerprint = createHash('sha256')
        .update(new X509Certificate(foreign).raw)
        .digest('hex');

      jest.isolateModules(() => {
        jest.doMock('./russian-trusted-root-ca', () => ({
          RUSSIAN_TRUSTED_ROOT_CA_PEM: foreign,
          RUSSIAN_TRUSTED_ROOT_CA_SHA256: '0'.repeat(64),
        }));
        const isolated = jest.requireActual<
          typeof import('./trust-russian-root-ca')
        >('./trust-russian-root-ca');

        expect(() => isolated.trustRussianRootCa(store)).toThrow(
          `Russian Trusted Root CA fingerprint mismatch: ${fingerprint}`,
        );
      });
      expect(setDefaultCACertificates).not.toHaveBeenCalled();
    });
  });

  describe('with the real node:tls', () => {
    const original = tls.getCACertificates('default');

    afterAll(() => {
      tls.setDefaultCACertificates(original);
    });

    it('makes the default certificates trust the root', () => {
      // Node приводит PEM к своему виду и меняет порядок, поэтому сравниваем множества без пробелов.
      const root = compact(RUSSIAN_TRUSTED_ROOT_CA_PEM);
      const before = new Set(original.map(compact));

      trustRussianRootCa();

      const after = new Set(tls.getCACertificates('default').map(compact));
      expect(after.has(root)).toBe(true);
      expect([...before].every((item) => after.has(item))).toBe(true);
      expect(after.size).toBe(before.size + (before.has(root) ? 0 : 1));
    });
  });
});

function compact(certificate: string): string {
  return certificate.replace(/\s+/g, '');
}
