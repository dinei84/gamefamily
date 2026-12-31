import { useId } from 'react';

interface ChoiceProps<T> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}

/** Acima disto, as opções não cabem lado a lado no celular. */
const MAX_IN_A_ROW = 5;
const MAX_WORDS_IN_A_ROW = 3;
const LONG_LABEL = 7;

export function Choice<T extends string | number>({ legend, options, value, onChange }: ChoiceProps<T>) {
  const name = useId();
  const wordy = options.some(({ label }) => label.length >= LONG_LABEL);
  return (
    <fieldset className={`choice ${options.length > (wordy ? MAX_WORDS_IN_A_ROW : MAX_IN_A_ROW) ? 'choice--many' : ''}`}>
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
