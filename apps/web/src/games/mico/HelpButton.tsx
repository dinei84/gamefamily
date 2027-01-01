import { MICO_POINTS, MICO_TURN_SECONDS } from '@gamefamily/shared';
import { HelpSheet } from '../common/HelpSheet';

export function HelpButton() {
  return (
    <HelpSheet>
      <p>Todo animal tem par, menos o Mico. Livre-se das suas cartas e não fique com ele.</p>
      <ul>
        <li>Na sua vez, puxe uma carta fechada do próximo jogador, em até {MICO_TURN_SECONDS} segundos.</li>
        <li>Se fizer par, ele é baixado sozinho. Se não, a carta fica com você. Nos dois casos a vez passa.</li>
        <li>Pegou o Mico? Disfarce: só você e quem o perdeu sabem. Embaralhe a mão quando quiser.</li>
        <li>Quem fica sem cartas está salvo. O último, com o Mico na mão, paga o mico.</li>
      </ul>
      <ul className="help__points">
        <li>1º a se salvar: {MICO_POINTS[0]} pontos</li>
        <li>2º: {MICO_POINTS[1]} pontos</li>
        <li>Outros salvos: {MICO_POINTS[2]} ponto</li>
        <li>Mico: 0</li>
      </ul>
    </HelpSheet>
  );
}
