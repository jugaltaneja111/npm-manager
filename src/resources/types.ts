import type { ReactElement } from 'react';

import type { HostApi } from '@/api/host-resource';
import type { HostType } from '@/api/hosts';
import type { NpmSession } from '@/api/session';
import type { RowDescription } from '@/components/resource-row';
import type { FilterAccessors } from '@/lib/resource-filter';

export type HostItem = {
  id: number;
  enabled: boolean;
  meta?: { nginx_online?: boolean; nginx_err?: string | null };
};

/** Everything the generic host screens need to show one NPM host type. */
export type HostDef<T extends HostItem, I extends object> = {
  /** Query key segment and route base, e.g. `redirection-hosts` → `/redirection-hosts`. */
  key: 'redirection-hosts' | 'dead-hosts' | 'streams';
  /** NPM's host type, for the log viewer. */
  hostType: HostType;
  api: HostApi<T, I>;
  /** Plural and singular, lower case: "redirection hosts" / "redirection host". */
  noun: string;
  singular: string;
  title: (item: T) => string;
  accessors: FilterAccessors<T>;
  describe: (item: T) => RowDescription;
  searchPlaceholder: string;
  Detail: (props: {
    item: T;
    onToggle: (enabled: boolean) => void;
    onEdit: () => void;
    onDelete: () => void;
    onLogs: () => void;
  }) => ReactElement;
  Form: (props: {
    serverId: string;
    session: NpmSession;
    item?: T;
    save: (body: I) => Promise<unknown>;
    onDone: () => void;
  }) => ReactElement;
};
