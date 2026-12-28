import { useEffect } from 'react';
import { useClient, useClientState } from './ClientContext';

const NOTICE_MS = 6000;

export function Notices() {
  const client = useClient();
  const { online, session, room, replaced, notice } = useClientState();
  const reconnecting = !online && !replaced && session !== null && room !== null;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(client.dismissNotice, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [client, notice]);

  return (
    <div className="notices" role="status">
      {reconnecting && <p className="notice notice--waiting">Reconectando…</p>}
      {notice && (
        <p className="notice">
          {notice}
          <button className="notice__close" onClick={client.dismissNotice}>
            Fechar
          </button>
        </p>
      )}
    </div>
  );
}
