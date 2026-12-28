import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { ClientState, RoomClient } from './client';

const Context = createContext<RoomClient | null>(null);

export function ClientProvider({ client, children }: { client: RoomClient; children: ReactNode }) {
  return <Context value={client}>{children}</Context>;
}

export function useClient(): RoomClient {
  const client = useContext(Context);
  if (!client) throw new Error('ClientProvider ausente');
  return client;
}

export function useClientState(): ClientState {
  const client = useClient();
  return useSyncExternalStore(client.subscribe, client.getState);
}
