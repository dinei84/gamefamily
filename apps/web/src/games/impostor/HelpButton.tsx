import { CLUE_SECONDS, IMPOSTOR_POINTS, LAST_CHANCE_SECONDS, type ImpostorSettings } from '@gamefamily/shared';
import { HelpSheet } from '../common/HelpSheet';

/** Como se joga, com as regras desta partida. */
export function HelpButton({ settings }: { settings: ImpostorSettings }) {
  const { rightVote, caught, escaped, stolen } = IMPOSTOR_POINTS;
  return (
    <HelpSheet>
      <p>Todos recebem a mesma palavra, menos o impostor, que só conhece o tema.</p>
      <h3>As dicas</h3>
      <ul>
        <li>
          Na sua vez, diga em voz alta uma palavra ou frase curta. São {CLUE_SECONDS} segundos, em {settings.laps === 1 ? 'uma volta' : `${settings.laps} voltas`}.
        </li>
        <li>Dica óbvia entrega a palavra ao impostor; dica vaga demais levanta suspeita.</li>
      </ul>
      <h3>A votação</h3>
      <ul>
        <li>O voto é secreto até todos votarem. O impostor é pego se for o mais votado; empate o salva.</li>
        <li>Se for pego, ele tem {LAST_CHANCE_SECONDS} segundos e um palpite para acertar a palavra e roubar os pontos.</li>
      </ul>
      <h3>Pontos</h3>
      <ul>
        <li>Votou no impostor: +{rightVote}, mesmo que ele escape.</li>
        <li>Impostor pego e errou a palavra: +{caught} para cada inocente.</li>
        <li>
          Impostor: +{escaped} se escapar, +{stolen} se for pego e acertar a palavra.
        </li>
      </ul>
    </HelpSheet>
  );
}
