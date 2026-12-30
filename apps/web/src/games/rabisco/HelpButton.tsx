import {
  BASE_POINTS,
  DIFFICULTIES,
  LATE_MAX_POINTS,
  LATE_START_SECONDS,
  LATE_STEP_POINTS,
  LATE_STEP_SECONDS,
  type RabiscoSettings,
} from '@gamefamily/shared';
import { useState } from 'react';
import { HelpIcon } from '../../platform/icons';
import { Sheet } from '../../platform/ui';
import { DIFFICULTY_LABEL } from './labels';

/** Como se joga, com as regras desta partida. */
export function HelpButton({ settings }: { settings: RabiscoSettings }) {
  const [open, setOpen] = useState(false);
  const teams = settings.mode === 'teams';
  return (
    <>
      <button type="button" className="button button--quiet button--icon" onClick={() => setOpen(true)} aria-label="Como se joga">
        <HelpIcon />
      </button>
      <Sheet open={open} title="Como se joga" onClose={() => setOpen(false)}>
        <div className="help">
          <p>
            Um desenha e {teams ? 'só a própria equipe adivinha' : 'todos os outros adivinham'}. Tema: <strong>{settings.theme}</strong>.
          </p>
          <h3>Quem desenha</h3>
          <ul>
            <li>Escolhe uma de três palavras e tem {settings.drawSeconds} segundos para desenhar. Não vale escrever.</li>
            <li>
              Precisa começar em {LATE_START_SECONDS} segundos. Depois disso perde {LATE_STEP_POINTS} pontos, e mais {LATE_STEP_POINTS} a
              cada {LATE_STEP_SECONDS} segundos parado, até {LATE_MAX_POINTS}.
            </li>
            {!teams && <li>Ganha até metade do valor da palavra: quanto mais gente acertar, melhor.</li>}
          </ul>
          <h3>Quem adivinha</h3>
          <ul>
            <li>Palpite à vontade: errar não tira pontos, e acentos não importam.</li>
            <li>Quanto antes acertar, mais pontos. No fim do tempo, a palavra vale metade.</li>
            <li>“Quase!” só aparece para você. Se acertar, não conte a ninguém.</li>
            {teams && <li>O primeiro acerto encerra a vez, e os pontos vão para a equipe.</li>}
          </ul>
          <h3>Quanto vale a palavra</h3>
          <ul className="help__points">
            {DIFFICULTIES.map((difficulty) => (
              <li key={difficulty}>
                <span className={`tag tag--${difficulty}`}>{DIFFICULTY_LABEL[difficulty]}</span> {BASE_POINTS[difficulty]}
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
