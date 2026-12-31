import { ANY_THEME, impostorSettingsSchema, THEMES, type ImpostorSettings } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const THEME_OPTIONS = ([ANY_THEME, ...THEMES] as const).map((value) => ({ value, label: value }));
const ROUNDS = ([3, 5, 8] as const).map((value) => ({ value, label: String(value) }));
const LAPS = ([1, 2] as const).map((value) => ({ value, label: String(value) }));

export function ImpostorSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = impostorSettingsSchema.catch(() => impostorSettingsSchema.parse({})).parse(raw);
  const { theme, rounds, laps } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Tema</dt>
            <dd>{theme}</dd>
          </div>
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
          <div>
            <dt>Voltas de dicas</dt>
            <dd>{laps}</dd>
          </div>
        </dl>
        <p className="hint">As dicas são em voz alta: fiquem perto uns dos outros. Só o anfitrião muda as regras.</p>
      </>
    );
  }

  const update = (patch: Partial<ImpostorSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="settings">
      <p className="hint">As dicas são em voz alta: fiquem perto uns dos outros. Com 5 ou mais pessoas fica melhor.</p>
      <Choice legend="Tema das palavras" options={THEME_OPTIONS} value={theme} onChange={(value) => update({ theme: value })} />
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <Choice legend="Voltas de dicas" options={LAPS} value={laps} onChange={(value) => update({ laps: value })} />
    </div>
  );
}
