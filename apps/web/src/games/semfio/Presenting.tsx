import { VOTE_POINTS, type SemfioAction, type SemfioPage, type SemfioView } from '@gamefamily/shared';
import { ConfirmButton } from '../../platform/ui';
import { Waiting } from './Creating';
import type { Drawings } from './SemfioScreen';
import { Sketch } from './Sketch';

type Book = NonNullable<SemfioView['book']>;

interface PresentingProps {
  view: SemfioView;
  book: Book;
  playerId: string;
  online: boolean;
  drawings: Drawings;
  send(action: SemfioAction): boolean;
  /** Só o anfitrião passa as páginas. */
  onNext: (() => void) | null;
}

function PageContent({ page, drawings }: { page: SemfioPage; drawings: Drawings }) {
  if (page.kind === 'text') return <p className="page__text">{page.text}</p>;
  if (page.drawing === null) return <p className="page__empty">Folha em branco</p>;
  return (
    <div className="page__sketch">
      <Sketch ops={drawings[page.drawing]} label={`Desenho de ${page.author.name}`} />
    </div>
  );
}

const credit = (page: SemfioPage) =>
  page.kind === 'drawing' ? `${page.author.name} ${page.drawing === null ? 'não desenhou' : 'desenhou'}` : page.fromGame ? 'Frase sorteada' : `${page.author.name} escreveu`;

/** Uma página por vez, a mesma para todos, com a anterior ao lado para comparar. */
export function Showing({ view, book, online, drawings, onNext }: PresentingProps) {
  const page = book.pages.at(-1)!;
  const before = book.pages.at(-2);
  const last = view.page + 1 === view.totalPages;
  return (
    <div className="semfio__body">
      <h1 className="semfio__title">
        Caderno de {book.owner}{' '}
        <small>
          {book.index + 1} de {book.count} · página {view.page + 1} de {view.totalPages}
        </small>
      </h1>
      {before && (
        <div className="before" aria-label="Página anterior" role="group">
          <small>Antes</small>
          <PageContent page={before} drawings={drawings} />
        </div>
      )}
      <section key={view.stepId} className="page" aria-live="polite">
        <h2>{credit(page)}</h2>
        <PageContent page={page} drawings={drawings} />
      </section>
      {onNext ? (
        <div className="semfio__controls">
          <button type="button" className="button" disabled={!online} onClick={onNext}>
            {last ? 'Ir para o voto' : 'Próxima página'}
          </button>
        </div>
      ) : (
        <p className="semfio__waiting">O anfitrião passa as páginas.</p>
      )}
    </div>
  );
}

export function Voting({ view, book, playerId, online, drawings, send, onNext }: PresentingProps) {
  const tally = view.phase === 'tally';
  const most = Math.max(1, ...book.pages.map(({ votes }) => votes ?? 0));
  const lastBook = book.index + 1 === book.count;
  return (
    <div className="semfio__body">
      <h1 className="semfio__title">
        {tally ? 'Os favoritos' : 'De qual página você mais gostou?'} <small>Caderno de {book.owner}</small>
      </h1>
      <ol className="pages" aria-label={tally ? 'Resultado' : 'Votação'}>
        {book.pages.map((page, index) => {
          const mine = page.author.id === playerId;
          const votable = !mine && !page.fromGame && !(page.kind === 'drawing' && page.drawing === null);
          const content = (
            <>
              <span className="page__credit">{mine && !page.fromGame ? `Você ${page.kind === 'text' ? 'escreveu' : 'desenhou'}` : credit(page)}</span>
              <PageContent page={page} drawings={drawings} />
            </>
          );
          return (
            <li key={index} className={tally && page.votes === most ? 'pages__best' : ''}>
              {!tally && votable ? (
                <button
                  type="button"
                  className="page page--votable"
                  aria-label={`Votar: ${credit(page)}${page.text ? `, ${page.text}` : ''}`}
                  aria-pressed={book.myVote === index}
                  disabled={!online}
                  onClick={() => send({ type: 'vote', stepId: view.stepId, page: index })}
                >
                  {content}
                </button>
              ) : (
                <div className="page">
                  {content}
                  {tally && (page.votes ?? 0) > 0 && (
                    <strong className="page__votes">
                      {page.votes} {page.votes === 1 ? 'voto' : 'votos'} · +{page.votes! * VOTE_POINTS}
                    </strong>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {tally && book.pages.every(({ votes }) => !votes) && <p className="semfio__waiting">Ninguém recebeu votos neste caderno.</p>}
      <div className="semfio__controls semfio__controls--stack">
        {!tally && <Waiting names={view.waitingFor} verb="votar" />}
        {onNext && !tally && (
          <ConfirmButton className="button button--quiet" question="Encerrar sem esperar?" onConfirm={onNext}>
            Encerrar votação
          </ConfirmButton>
        )}
        {onNext && tally && (
          <button type="button" className="button" disabled={!online} onClick={onNext}>
            {!lastBook ? 'Próximo caderno' : view.round < view.totalRounds ? 'Próxima rodada' : 'Ver o pódio'}
          </button>
        )}
      </div>
    </div>
  );
}
