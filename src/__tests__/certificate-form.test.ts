import {
  letsEncryptDefaults,
  letsEncryptFormSchema,
  letsEncryptPayload,
} from '@/lib/certificate-form';

const parse = (over: object) =>
  letsEncryptFormSchema.safeParse({ ...letsEncryptDefaults(), ...over });
const messages = (over: object) => parse(over).error?.issues.map((i) => i.message) ?? [];

describe("Let's Encrypt form", () => {
  it('builds an HTTP-challenge payload without DNS fields', () => {
    const v = letsEncryptFormSchema.parse({
      ...letsEncryptDefaults(),
      domains: 'A.example.com\nb.example.com',
    });
    expect(letsEncryptPayload(v)).toEqual({
      domain_names: ['a.example.com', 'b.example.com'],
      dns_challenge: false,
      key_type: 'ecdsa',
    });
  });

  it('builds a DNS-challenge payload with provider, credentials and propagation', () => {
    const v = letsEncryptFormSchema.parse({
      ...letsEncryptDefaults(),
      domains: '*.example.com',
      challenge: 'dns',
      dns_provider: 'cloudflare',
      dns_provider_credentials: 'dns_cloudflare_api_token = abc',
      propagation_seconds: '60',
      key_type: 'rsa',
    });
    expect(letsEncryptPayload(v)).toEqual({
      domain_names: ['*.example.com'],
      dns_challenge: true,
      key_type: 'rsa',
      dns_provider: 'cloudflare',
      dns_provider_credentials: 'dns_cloudflare_api_token = abc',
      propagation_seconds: 60,
    });
  });

  it('validates DNS fields, wildcards and propagation', () => {
    expect(messages({ domains: 'a.com', challenge: 'dns' })).toEqual(
      expect.arrayContaining(['Choose your DNS provider', 'Enter the provider credentials']),
    );
    expect(messages({ domains: '*.a.com' })).toContain('Wildcard domains need the DNS challenge');
    expect(messages({ domains: 'a.com', propagation_seconds: 'soon' })).toContain(
      'Seconds between 0 and 3600, or empty',
    );
  });
});
