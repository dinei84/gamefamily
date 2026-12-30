import { ANY_THEME, rabiscoSettingsSchema, THEMES, type RabiscoSettings } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const MODES = [
  { value: 'solo', label: 'Individual' },
  { value: 'teams', label: 'Equipes' },
] as const;
const THEME_OPTIONS = ([ANY_THEME, ...THEMES] as const).map((value) => ({ value, label: value }));
const ROUNDS = [1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }));
const TIMES = ([60, 90, 120] as const).map((value) => ({ value, label: `${value} s` }));

const MODE_HINT: Record<RabiscoSettings['mode'], string> = {
  solo: 'Um desenha e todos os outros tentam adivinhar.',
  teams: 'Um desenha e só a própria equipe adivinha.',
};

export function RabiscoSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = rabiscoSettingsSchema.catch(() => rabiscoSettingsSchema.parse({})).parse(raw);
  const { mode, theme, rounds, drawSeconds } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Modo</dt>
            <dd>{mode === 'solo' ? 'Individual' : 'Equipes'}</dd>
          </div>
          <div>
            <dt>Tema</dt>
            <dd>{theme}</dd>
          </div>
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
          <div>
            <dt>Tempo</dt>
            <dd>{drawSeconds} s</dd>
          </div>
        </dl>
        <p className="hint">{MODE_HINT[mode]} Só o anfitrião muda as regras.</p>
      </>
    );
  }

  const update = (patch: Partial<RabiscoSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="settings">
      <Choice legend="Modo" options={MODES} value={mode} onChange={(value) => update({ mode: value })} />
      <p className="hint">{MODE_HINT[mode]}</p>
      <Choice legend="Tema das palavras" options={THEME_OPTIONS} value={theme} onChange={(value) => update({ theme: value })} />
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <Choice legend="Tempo para desenhar" options={TIMES} value={drawSeconds} onChange={(value) => update({ drawSeconds: value })} />
    </div>
  );
}
