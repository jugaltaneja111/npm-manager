import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import { Text } from 'react-native';

/**
 * Icons used in the app: SF Symbol on iOS, Material Symbol on Android (both via expo-symbols),
 * and a text glyph anywhere neither is available (web preview).
 */
const ICONS = {
  add: { ios: 'plus', android: 'add', glyph: '+' },
  servers: { ios: 'server.rack', android: 'dns', glyph: '☰' },
  info: { ios: 'info.circle', android: 'info', glyph: 'ⓘ' },
  check: { ios: 'checkmark', android: 'check', glyph: '✓' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', glyph: '›' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', glyph: '⌄' },
  lock: { ios: 'lock.fill', android: 'lock', glyph: '🔒' },
  dashboard: { ios: 'square.grid.2x2', android: 'grid_view', glyph: '▦' },
  proxy: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', glyph: '⇄' },
  redirect: { ios: 'arrow.turn.up.right', android: 'turn_right', glyph: '↪' },
  stream: { ios: 'point.3.connected.trianglepath.dotted', android: 'hub', glyph: '⋈' },
  notFound: { ios: 'nosign', android: 'block', glyph: '⊘' },
  shield: { ios: 'shield', android: 'shield', glyph: '⛨' },
  certificate: { ios: 'checkmark.seal', android: 'verified', glyph: '✓' },
  accessList: { ios: 'person.badge.key', android: 'key', glyph: '⚿' },
  logs: { ios: 'doc.text.magnifyingglass', android: 'article', glyph: '≡' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', glyph: '↻' },
  auditLog: { ios: 'list.bullet.rectangle', android: 'history', glyph: '☰' },
  settings: { ios: 'gearshape', android: 'settings', glyph: '⚙' },
  sidebar: { ios: 'sidebar.left', android: 'left_panel_close', glyph: '◧' },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
}) {
  const { ios, android, glyph } = ICONS[name];
  return (
    <SymbolView
      name={{ ios, android }}
      size={size}
      tintColor={color}
      fallback={<Text style={{ fontSize: size * 0.9, color, lineHeight: size }}>{glyph}</Text>}
    />
  );
}
