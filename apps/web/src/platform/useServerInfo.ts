import type { ServerInfo } from '@gamefamily/shared';
import { useEffect, useState } from 'react';

const RETRY_MS = 3000;

/** Jogos e endereços do servidor; insiste até o servidor responder. */
export function useServerInfo(): { info: ServerInfo | null; failed: boolean } {
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const response = await fetch('/api/info');
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as ServerInfo;
        if (!active) return;
        setInfo(body);
        setFailed(false);
      } catch {
        if (!active) return;
        setFailed(true);
        timer = setTimeout(load, RETRY_MS);
      }
    };
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return { info, failed };
}
