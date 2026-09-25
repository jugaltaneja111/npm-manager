import { countHosts, expiringCertificates } from '@/lib/dashboard';
import { daysUntil, parseNpmDate } from '@/lib/dates';

const NOW = Date.parse('2026-09-25T12:00:00Z');

describe('parseNpmDate', () => {
  it('reads SQLite UTC timestamps and ISO strings', () => {
    expect(parseNpmDate('2026-09-25 12:00:00')).toBe(NOW);
    expect(parseNpmDate('2026-09-25T12:00:00.000Z')).toBe(NOW);
    expect(parseNpmDate(null)).toBeNull();
    expect(parseNpmDate('nope')).toBeNull();
  });

  it('counts whole days', () => {
    expect(daysUntil(NOW + 36 * 3600_000, NOW)).toBe(1);
    expect(daysUntil(NOW - 3600_000, NOW)).toBe(-1);
  });
});

describe('countHosts', () => {
  it('splits enabled, disabled and offline', () => {
    expect(
      countHosts([
        { id: 1, enabled: true, meta: { nginx_online: true } },
        { id: 2, enabled: true, meta: { nginx_online: false, nginx_err: 'bad' } },
        { id: 3, enabled: false, meta: { nginx_online: false } },
        { id: 4, enabled: true },
      ]),
    ).toEqual({ total: 4, enabled: 3, disabled: 1, offline: 1 });
  });
});

describe('expiringCertificates', () => {
  const cert = (id: number, expires_on: string | null) => ({
    id,
    provider: 'letsencrypt',
    nice_name: `c${id}`,
    domain_names: [`c${id}.example.com`],
    expires_on,
  });

  it('keeps certificates within 30 days, soonest first, including expired', () => {
    const result = expiringCertificates(
      [
        cert(1, '2026-12-01 00:00:00'), // ~67 days
        cert(2, '2026-10-05 12:00:00'), // 10 days
        cert(3, '2026-09-20 00:00:00'), // expired
        cert(4, null),
      ],
      30,
      NOW,
    );
    expect(result.map((c) => [c.id, c.daysLeft])).toEqual([
      [3, -6],
      [2, 10],
    ]);
  });
});
