import type { RedirectionHost, Stream } from '@/api/schemas';
import {
  deadHostDefaults,
  deadHostFormSchema,
  deadHostPayload,
  redirectionDefaults,
  redirectionFormSchema,
  redirectionPayload,
  redirectionTarget,
  streamDefaults,
  streamFormSchema,
  streamPayload,
} from '@/lib/host-forms';

const redirect: RedirectionHost = {
  id: 1,
  created_on: '',
  modified_on: '',
  domain_names: ['old.example.com'],
  forward_http_code: 302,
  forward_scheme: 'https',
  forward_domain_name: 'new.example.com',
  preserve_path: false,
  certificate_id: 4,
  ssl_forced: true,
  hsts_enabled: false,
  hsts_subdomains: true,
  http2_support: true,
  block_exploits: true,
  advanced_config: '',
  enabled: true,
};

describe('redirection form', () => {
  it('round-trips a host and applies the SSL rules', () => {
    expect(redirectionPayload(redirectionFormSchema.parse(redirectionDefaults(redirect)))).toEqual({
      domain_names: ['old.example.com'],
      forward_scheme: 'https',
      forward_domain_name: 'new.example.com',
      forward_http_code: 302,
      preserve_path: false,
      block_exploits: true,
      advanced_config: '',
      certificate_id: 4,
      ssl_forced: true,
      http2_support: true,
      hsts_enabled: false,
      hsts_subdomains: false, // needs HSTS
    });
  });

  it('defaults like NPM (auto scheme, 301, preserve path) and requires a target', () => {
    const r = redirectionFormSchema.safeParse({ ...redirectionDefaults(), domains: 'a.com' });
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Enter where to redirect to']);
    expect(redirectionDefaults()).toMatchObject({
      forward_scheme: 'auto',
      forward_http_code: 301,
      preserve_path: true,
    });
  });

  it('describes the target', () => {
    expect(redirectionTarget(redirect)).toBe('302 → https://new.example.com');
    expect(redirectionTarget({ ...redirect, forward_scheme: 'auto' })).toBe(
      '302 → new.example.com',
    );
  });
});

describe('404 host form', () => {
  it('builds the payload', () => {
    const v = deadHostFormSchema.parse({ ...deadHostDefaults(), domains: 'Gone.example.com' });
    expect(deadHostPayload(v)).toEqual({
      domain_names: ['gone.example.com'],
      advanced_config: '',
      certificate_id: 0,
      ssl_forced: false,
      http2_support: false,
      hsts_enabled: false,
      hsts_subdomains: false,
    });
  });
});

describe('stream form', () => {
  const base = {
    ...streamDefaults(),
    incoming_port: '2222',
    forwarding_host: 'nas.lan',
    forwarding_port: '22',
  };
  const messages = (v: object) =>
    streamFormSchema.safeParse(v).error?.issues.map((i) => i.message) ?? [];

  it('builds the payload with numeric ports', () => {
    expect(streamPayload(streamFormSchema.parse(base))).toEqual({
      incoming_port: 2222,
      forwarding_host: 'nas.lan',
      forwarding_port: 22,
      tcp_forwarding: true,
      udp_forwarding: false,
      certificate_id: 0,
    });
  });

  it('needs TCP or UDP, TCP for TLS, and a bare host', () => {
    expect(messages({ ...base, tcp_forwarding: false, udp_forwarding: false })).toContain(
      'Turn on TCP, UDP or both',
    );
    expect(
      messages({ ...base, tcp_forwarding: false, udp_forwarding: true, certificate_id: 2 }),
    ).toContain('TLS termination needs TCP forwarding');
    expect(messages({ ...base, forwarding_host: 'http://nas.lan' })).toContain(
      'Host only: no spaces, scheme or path',
    );
    expect(messages({ ...base, incoming_port: '99999' })).toContain('Port must be 1–65535');
  });

  it('round-trips a stream', () => {
    const s: Stream = {
      id: 1,
      created_on: '',
      modified_on: '',
      incoming_port: 9000,
      forwarding_host: '192.168.0.60',
      forwarding_port: 22,
      tcp_forwarding: true,
      udp_forwarding: true,
      certificate_id: 0,
      enabled: true,
    };
    expect(streamPayload(streamFormSchema.parse(streamDefaults(s)))).toMatchObject({
      incoming_port: 9000,
      forwarding_port: 22,
      udp_forwarding: true,
    });
  });
});
