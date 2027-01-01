import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const UndoIcon = () => (
  <Icon>
    <path d="M8.5 4.5 4 9.2l4.8 4.3" />
    <path d="M4.5 9.2C11 8 19.5 8.6 19.7 14.5c.1 3-2.6 5-6.7 5" />
  </Icon>
);
export const TrashIcon = () => (
  <Icon>
    <path d="M4 6.7c5-.6 11-.6 16 0M9 6V3.8h6V6M6 7l1 13.2h10L18 7M10 11l.3 5.5M14 11l-.3 5.5" />
  </Icon>
);
export const EraserIcon = () => (
  <Icon>
    <path d="m4 14.5 9.5-10 6.5 6-8.5 9H8.5zM8.5 9.8l6.5 6M11.5 19.5H20" />
  </Icon>
);
export const TrophyIcon = () => (
  <Icon>
    <path d="M7.5 4h9c.3 6-1 10-4.5 10S7.2 10 7.5 4ZM7.5 5.5H4c0 3.5 1.5 5 4 5M16.5 5.5H20c0 3.5-1.5 5-4 5M12 14v4M8 20h8" />
  </Icon>
);
export const SendIcon = () => (
  <Icon>
    <path d="M4 12.3c5-.5 10-.5 15.5-.3M13.5 5.5c2 2.5 4 4.5 6.3 6.4-2.3 2-4.3 4.2-6 6.6" />
  </Icon>
);
export const CopyIcon = () => (
  <Icon>
    <path d="M9 8.5h10.5V20H9zM15 8V4H4.5v11.5H8.5" />
  </Icon>
);
export const InviteIcon = () => (
  <Icon>
    <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5M20 14v3M14 20h3M20 20v.1" />
  </Icon>
);
export const HelpIcon = () => (
  <Icon>
    <path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM9.3 9.6c.2-3.6 5.6-3.4 5.4-.2-.1 2-2.7 2.1-2.7 4.3M12 17v.1" />
  </Icon>
);
/** Porta com a seta para fora. */
export const ExitIcon = () => (
  <Icon>
    <path d="M13.5 4H5v16h8.5M10 12h10.3M16.5 7.8c1.2 1.6 2.4 2.9 4 4.2-1.6 1.2-2.9 2.6-4 4.2" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon>
    <path d="M8.5 5v14M15.5 5v14" />
  </Icon>
);
export const PlayIcon = () => (
  <Icon>
    <path d="M7.5 4.5 19 12 7.5 19.5z" />
  </Icon>
);
