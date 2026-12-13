import type { RowStatus } from '@/components/resource-row';

/** What VoiceOver / TalkBack says for a host row: the status is otherwise only a coloured dot. */
export function hostA11ySummary(h: {
  title: string;
  extra?: number;
  detail: string;
  status: RowStatus;
  ssl: boolean;
}): string {
  const more = h.extra && h.extra > 0 ? ` and ${h.extra} more` : '';
  return `${h.title}${more}, ${h.detail}, ${h.status}${h.ssl ? ', SSL' : ''}`;
}
