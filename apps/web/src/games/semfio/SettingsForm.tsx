import { semfioSettingsSchema, type SemfioSettings } from '@gamefamily/shared';
import { Choice } from '../common/Choice';
import type { SettingsFormProps } from '../types';

const TIMES = ([60, 90, 120] as const).map((value) => ({ value, label: `${value} s` }));
const ROUNDS = [1, 2, 3].map((value) => ({ value, label: String(value) }));

export function SemfioSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = semfioSettingsSchema.catch(() => semfioSettingsSchema.parse({})).parse(raw);
  const { drawSeconds, rounds } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Tempo para desenhar</dt>
            <dd>{drawSeconds} s</dd>
          </div>
          <div>
            <dt>Rodadas</dt>
            <dd>{rounds}</dd>
          </div>
        </dl>
        <p className="hint">Ninguém precisa saber desenhar: quanto pior, melhor. Só o anfitrião muda as regras.</p>
      </>
    );
  }

  const update = (patch: Partial<SemfioSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="settings">
      <p className="hint">Todos escrevem e desenham ao mesmo tempo. Com 5 ou mais pessoas fica melhor.</p>
      <Choice legend="Tempo para desenhar" options={TIMES} value={drawSeconds} onChange={(value) => update({ drawSeconds: value })} />
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <p className="hint">Uma rodada é longa: com 6 pessoas, até 7 minutos de criação, mais a apresentação.</p>
    </div>
  );
}
