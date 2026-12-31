import { DESCRIBE_SECONDS, PHRASE_SECONDS, VOTE_POINTS, type SemfioSettings } from '@gamefamily/shared';
import { HelpSheet } from '../common/HelpSheet';

/** Como se joga, com as regras desta partida. */
export function HelpButton({ settings }: { settings: SemfioSettings }) {
  return (
    <HelpSheet>
      <p>Uma frase passa de mão em mão, ora desenhada, ora descrita, e chega ao fim irreconhecível.</p>
      <h3>Criar</h3>
      <ul>
        <li>Cada um abre um caderno com uma frase, em {PHRASE_SECONDS} segundos. Sem ideia, toque em Sortear.</li>
        <li>
          Os cadernos passam adiante: um desenha a frase ({settings.drawSeconds} s), o próximo descreve só o desenho ({DESCRIBE_SECONDS} s), e assim por diante.
        </li>
        <li>Você só vê a página anterior. Se o tempo acabar, vale o que estiver feito.</li>
      </ul>
      <h3>Ver no que deu</h3>
      <ul>
        <li>Os cadernos se abrem um por vez, para todos juntos. O anfitrião passa as páginas.</li>
        <li>No fim de cada caderno, vote na página de que mais gostou. Cada voto vale {VOTE_POINTS} pontos para quem a fez.</li>
        <li>Frase sorteada e página em branco não recebem votos.</li>
      </ul>
    </HelpSheet>
  );
}
