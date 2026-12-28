import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { copyText } from './clipboard';
import { CopyIcon, InviteIcon } from './icons';
import { shareUrl } from './roomUrl';
import { Sheet } from './ui';
import { useServerInfo } from './useServerInfo';

/** Código, link e QR code da sala. */
export function Invite({ code }: { code: string }) {
  const { info } = useServerInfo();
  const lanUrls = info?.lanUrls ?? null;
  const [copied, setCopied] = useState<boolean | null>(null);
  const url = shareUrl(code, window.location, lanUrls ?? [], import.meta.env.DEV);

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <section className="lobby__invite" aria-label="Convite">
      <div className="lobby__code">
        <h1>
          Sala <strong aria-label={[...code].join(' ')}>{code}</strong>
        </h1>
        {url && (
          <>
            <p className="lobby__url">{url.replace(/^http:\/\//, '')}</p>
            <button className="button button--quiet button--small" onClick={async () => setCopied(await copyText(url))}>
              <CopyIcon />
              <span aria-live="polite">{copied === null ? 'Copiar link' : copied ? 'Copiado!' : 'Copie o texto acima'}</span>
            </button>
          </>
        )}
        {!url && lanUrls && <p>Não encontrei o endereço desta máquina na rede. Confira se ela está no Wi-Fi.</p>}
      </div>
      {url && (
        <figure className="lobby__qr">
          <QRCodeSVG value={url} marginSize={2} title={`QR code para entrar na sala ${code}`} />
          <figcaption>Aponte a câmera, no mesmo Wi-Fi</figcaption>
        </figure>
      )}
    </section>
  );
}

/** O convite a um toque, no meio de qualquer jogo. Com `label`, vira um botão com texto. */
export function InviteButton({ code, label }: { code: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`button button--quiet ${label ? '' : 'button--icon'}`}
        onClick={() => setOpen(true)}
        aria-label={label ? undefined : 'Convidar para a sala'}
      >
        <InviteIcon />
        {label}
      </button>
      <Sheet open={open} title="Convidar" onClose={() => setOpen(false)}>
        <Invite code={code} />
      </Sheet>
    </>
  );
}

/** Convite sempre à vista na tela grande do anfitrião; o CSS de cada jogo diz quando há espaço. */
export function InviteCorner({ code }: { code: string }) {
  const { info } = useServerInfo();
  const url = info && shareUrl(code, window.location, info.lanUrls, import.meta.env.DEV);
  if (!url) return null;
  return (
    <aside className="invite-corner" aria-label="Convite">
      <QRCodeSVG value={url} marginSize={2} title={`QR code para entrar na sala ${code}`} />
      <p>
        Entre na sala <strong>{code}</strong>
      </p>
    </aside>
  );
}
