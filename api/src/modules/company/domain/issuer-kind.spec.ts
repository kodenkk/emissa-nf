import {
  assertIssuanceAvailable,
  assertIssuerMatchesRegistry,
} from './issuer-kind';

describe('individual issuers', () => {
  it.each(['pfae_services', 'pfae_rental', 'prpf'] as const)(
    'keeps %s out of the corporate calculation and issuance paths',
    (issuerKind) => {
      const rural = issuerKind === 'prpf';
      expect(() =>
        assertIssuanceAvailable({ issuerKind }, rural ? 'nfe' : 'nfse', 'test'),
      ).not.toThrow();
      expect(() =>
        assertIssuanceAvailable({ issuerKind }, rural ? 'nfse' : 'nfe', 'test'),
      ).toThrow();
      expect(() =>
        assertIssuanceAvailable({ issuerKind }, 'nfce', 'test'),
      ).toThrow();
      expect(() =>
        assertIssuerMatchesRegistry(issuerKind, rural ? '4120' : '4138'),
      ).not.toThrow();
      expect(() =>
        assertIssuerMatchesRegistry(issuerKind, rural ? '4138' : '4120'),
      ).toThrow();
      expect(() => assertIssuerMatchesRegistry(issuerKind, '2062')).toThrow();
      expect(() => assertIssuanceAvailable({ issuerKind })).toThrow();
    },
  );
  it('supports legacy companies but does not accept a known individual as MEI', () => {
    expect(() => assertIssuanceAvailable({})).not.toThrow();
    expect(() => assertIssuerMatchesRegistry('company', '4138')).toThrow();
    expect(() => assertIssuerMatchesRegistry('company', '4120')).toThrow();
    expect(() => assertIssuerMatchesRegistry('company', '2062')).not.toThrow();
  });
});
