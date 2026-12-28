import {
  MAX_CATEGORIES,
  MIN_CATEGORIES,
  STOP_CATEGORIES,
  STOP_CATEGORY_IDS,
  stopSettingsSchema,
  type StopCategory,
  type StopSettings,
} from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const ROUNDS = ([3, 5, 8] as const).map((value) => ({ value, label: String(value) }));
const TIMES = ([60, 90, 120] as const).map((value) => ({ value, label: `${value} s` }));

export function StopSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = stopSettingsSchema.catch(() => stopSettingsSchema.parse({})).parse(raw);
  const { rounds, writeSeconds, categories } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
          <div>
            <dt>Tempo</dt>
            <dd>{writeSeconds} s</dd>
          </div>
          <div>
            <dt>Categorias</dt>
            <dd>{categories.length}</dd>
          </div>
        </dl>
        <p className="hint">{categories.map((id) => STOP_CATEGORIES[id]).join(', ')}. Só o anfitrião muda as regras.</p>
      </>
    );
  }

  const update = (patch: Partial<StopSettings>) => onChange({ ...settings, ...patch });
  const toggle = (id: StopCategory) =>
    // Sempre na ordem da lista, não na ordem dos toques.
    update({ categories: STOP_CATEGORY_IDS.filter((other) => (other === id) !== categories.includes(other)) });
  const locked = (id: StopCategory) => (categories.includes(id) ? categories.length <= MIN_CATEGORIES : categories.length >= MAX_CATEGORIES);

  return (
    <div className="settings">
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <Choice legend="Tempo para escrever" options={TIMES} value={writeSeconds} onChange={(value) => update({ writeSeconds: value })} />
      <fieldset className="choice choice--many">
        <legend>
          Categorias ({categories.length}, de {MIN_CATEGORIES} a {MAX_CATEGORIES})
        </legend>
        <div className="choice__options">
          {STOP_CATEGORY_IDS.map((id) => (
            <label key={id}>
              <input type="checkbox" checked={categories.includes(id)} disabled={locked(id)} onChange={() => toggle(id)} />
              <span>{STOP_CATEGORIES[id]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
