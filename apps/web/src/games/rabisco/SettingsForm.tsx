import { rabiscoSettingsSchema, type RabiscoSettings } from '@gamefamily/shared';
import { useId } from 'react';
import type { SettingsFormProps } from '../types';

const MODES = [
  { value: 'solo', label: 'Individual' },
  { value: 'teams', label: 'Equipes' },
] as const;
const ROUNDS = [1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }));
const TIMES = ([60, 90, 120] as const).map((value) => ({ value, label: `${value} s` }));

const MODE_HINT: Record<RabiscoSettings['mode'], string> = {
  solo: 'Um desenha e todos os outros tentam adivinhar.',
  teams: 'Um desenha e só a própria equipe adivinha.',
};

export function RabiscoSettingsForm({ settings: raw, editable, onChange }: SettingsFormProps) {
  const settings = rabiscoSettingsSchema.catch(() => rabiscoSettingsSchema.parse({})).parse(raw);
  const { mode, rounds, drawSeconds } = settings;

  if (!editable) {
    return (
      <>
        <dl className="settings-summary">
          <div>
            <dt>Modo</dt>
            <dd>{mode === 'solo' ? 'Individual' : 'Equipes'}</dd>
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
      <Choice legend="Rodadas" options={ROUNDS} value={rounds} onChange={(value) => update({ rounds: value })} />
      <Choice legend="Tempo para desenhar" options={TIMES} value={drawSeconds} onChange={(value) => update({ drawSeconds: value })} />
    </div>
  );
}

interface ChoiceProps<T> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}

function Choice<T extends string | number>({ legend, options, value, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div className="choice__options">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
