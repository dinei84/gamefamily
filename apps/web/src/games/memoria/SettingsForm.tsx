import { ANY_THEME, MEMORIA_THEMES, memoriaSettingsSchema, type MemoriaSettings } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const THEME_OPTIONS = ([ANY_THEME, ...MEMORIA_THEMES] as const).map((value) => ({ value, label: value }));
const PAIRS = ([6, 10, 15, 20] as const).map((value) => ({ value, label: String(value) }));
const SECONDS = ([10, 20, 30] as const).map((value) => ({ value, label: `${value} s` }));

export function MemoriaSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = memoriaSettingsSchema.catch(() => memoriaSettingsSchema.parse({})).parse(raw);
  const { theme, pairs, turnSeconds } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Figuras</dt>
            <dd>{theme}</dd>
          </div>
          <div>
            <dt>Pares</dt>
            <dd>{pairs}</dd>
          </div>
          <div>
            <dt>Tempo por vez</dt>
            <dd>{turnSeconds} s</dd>
          </div>
        </dl>
        <p className="hint">Só o anfitrião muda as regras.</p>
      </>
    );
  }

  const update = (patch: Partial<MemoriaSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="settings">
      <Choice legend="Figuras" options={THEME_OPTIONS} value={theme} onChange={(value) => update({ theme: value })} />
      <Choice legend="Pares" options={PAIRS} value={pairs} onChange={(value) => update({ pairs: value })} />
      <Choice legend="Tempo por vez" options={SECONDS} value={turnSeconds} onChange={(value) => update({ turnSeconds: value })} />
      <p className="hint">Joga um de cada vez: com mais de 6 pessoas, a espera fica longa.</p>
    </div>
  );
}
