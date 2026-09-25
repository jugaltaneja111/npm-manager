// Runs against the disposable npm-test container only (see docker/test-npm).
const baseUrl = (process.env.TEST_NPM_URL ?? 'http://127.0.0.1:8181').replace(/\/+$/, '');

describe('npm-test instance', () => {
  it('reports status OK and version 2.15.x', async () => {
    const res = await fetch(`${baseUrl}/api/`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: 'OK', setup: true, version: { major: 2, minor: 15 } });
  });
});
