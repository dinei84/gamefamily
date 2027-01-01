import { micoSettingsSchema, type MicoSettings } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const ROUNDS = ([1, 3, 5] as const).map((value) => ({ value, label: String(value) }));
const BREAKS = ([5, 10, 20, 30] as const).map((value) => ({ value, label: `${value} s` }));

export function MicoSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = micoSettingsSchema.catch(() => micoSettingsSchema.parse({})).parse(raw);
  const { rounds, breakSeconds } = settings;
  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
          <div>
            <dt>Intervalo entre rodadas</dt>
            <dd>{breakSeconds} s</dd>
          </div>
        </dl>
        <p className="hint">Não mostre a sua mão a ninguém. Só o anfitrião muda as regras.</p>
      </>
    );
  }
  const update = (patch: Partial<MicoSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="settings">
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <Choice legend="Intervalo entre rodadas" options={BREAKS} value={breakSeconds} onChange={(value) => update({ breakSeconds: value })} />
      <p className="hint">De 2 a 10 pessoas; com 3 ou mais fica melhor. Não mostre a sua mão a ninguém.</p>
    </div>
  );
}
