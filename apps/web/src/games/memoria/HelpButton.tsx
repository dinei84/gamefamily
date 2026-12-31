import { PEEK_SECONDS, type MemoriaSettings } from '@gamefamily/shared';
import { HelpSheet } from '../common/HelpSheet';

/** Como se joga, com as regras desta partida. */
export function HelpButton({ settings }: { settings: MemoriaSettings }) {
  return (
    <HelpSheet>
      <p>São {settings.pairs} pares escondidos, na mesma mesa para todos.</p>
      <ul>
        <li>Na sua vez, vire duas cartas em até {settings.turnSeconds} segundos. Todos veem quais são.</li>
        <li>Formou par: você ganha 1 ponto e joga de novo.</li>
        <li>Não formou: as cartas ficam {PEEK_SECONDS} segundos à vista, desviram, e a vez passa.</li>
        <li>Quando saem todos os pares, vence quem achou mais.</li>
      </ul>
    </HelpSheet>
  );
}
