import { micoSettingsSchema } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const ROUNDS = ([1, 3, 5] as const).map((value) => ({ value, label: String(value) }));

export function MicoSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const { rounds } = micoSettingsSchema.catch(() => micoSettingsSchema.parse({})).parse(raw);
  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
        </dl>
        <p className="hint">Não mostre a sua mão a ninguém. Só o anfitrião muda as regras.</p>
      </>
    );
  }
  return (
    <div className="settings">
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => onChange({ rounds: value })} />
      <p className="hint">De 2 a 10 pessoas; com 3 ou mais fica melhor. Não mostre a sua mão a ninguém.</p>
    </div>
  );
}
