import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';

describe('HomeScreen', () => {
  it('explains how servers are added', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('Manage your Nginx Proxy Manager servers.')).toBeTruthy();
    expect(screen.getByText(/LAN IP, Tailscale IP or HTTPS address/)).toBeTruthy();
  });
});
