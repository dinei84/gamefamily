import type { RabiscoView } from '@gamefamily/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { joinNames } from '../common/scores';

const SHOWN_MS = 3000;
const PIECES = ['🎉', '🎊', '⭐', '🎈', '✨', '🥳'];
const PIECE_COUNT = 24;

interface Party {
  /** Último acerto comemorado: um novo reinicia a animação. */
  id: number;
  winners: { playerId: string; name: string }[];
}

const lastIdOf = (feed: RabiscoView['feed']) => feed.at(-1)?.id ?? 0;

/** Festa na tela de todos, com o nome de quem acabou de acertar. */
export function Celebration({ view, playerId }: { view: RabiscoView; playerId: string }) {
  const [party, setParty] = useState<Party | null>(null);
  // O que já estava na lista quando a tela abriu (entrada, recarga) não é novidade.
  const seen = useRef(lastIdOf(view.feed));

  useEffect(() => {
    const winners = view.feed.filter((item) => item.kind === 'correct' && item.id > seen.current);
    seen.current = Math.max(seen.current, lastIdOf(view.feed));
    if (winners.length > 0) {
      setParty((current) => ({ id: seen.current, winners: [...(current?.winners ?? []), ...winners] }));
    }
  }, [view.feed]);

  // A vez seguinte começa sem a festa da anterior.
  useEffect(() => {
    if (view.phase === 'choosing') setParty(null);
  }, [view.phase]);

  useEffect(() => {
    if (!party) return;
    const timer = setTimeout(() => setParty(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [party]);

  return (
    <div className="celebration" role="status">
      {party && (
        <div key={party.id} className="celebration__party">
          {Array.from({ length: PIECE_COUNT }, (_, index) => (
            <span key={index} className="celebration__piece" style={pieceStyle(index)} aria-hidden="true">
              {PIECES[index % PIECES.length]}
            </span>
          ))}
          <p className="celebration__banner">
            <span className="celebration__emoji" aria-hidden="true">
              🎉
            </span>
            <span>{cheer(party, playerId)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

function cheer({ winners }: Party, playerId: string): string {
  const others = winners.filter((winner) => winner.playerId !== playerId).map((winner) => winner.name);
  const names = others.length < winners.length ? ['Você', ...others] : others;
  return `${joinNames(names)} ${names.length === 1 ? 'acertou' : 'acertaram'}!`;
}

/** Espalha sem sorteio: passos primos entre si não formam desenho visível. */
const pieceStyle = (index: number) =>
  ({
    '--x': `${(index * 37) % 100}%`,
    '--size': `${1.2 + ((index * 5) % 7) / 5}rem`,
    '--time': `${1.6 + ((index * 3) % 5) / 5}s`,
    '--delay': `${((index * 7) % 10) / 20}s`,
    '--drift': `${((index * 29) % 80) - 40}px`,
    '--spin': `${((index * 113) % 720) - 360}deg`,
  }) as CSSProperties;
