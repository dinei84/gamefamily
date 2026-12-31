import { COLORS, WIDTHS } from '@gamefamily/shared';
import { EraserIcon, TrashIcon, UndoIcon } from '../../platform/icons';
import { ConfirmButton } from '../../platform/ui';
import './drawing/drawing.css';
import type { Tool } from './drawing/useDrawInput';
import { COLOR_LABELS, WIDTH_LABELS } from './labels';

const ERASER = 1;

interface Props {
  tool: Tool;
  onChange(tool: Tool): void;
  onUndo(): void;
  onClear(): void;
}

export function Toolbar({ tool, onChange, onUndo, onClear }: Props) {
  return (
    <div className="tools" role="toolbar" aria-label="Materiais de desenho">
      {COLORS.map(
        (color, index) =>
          index !== ERASER && (
            <button
              key={color}
              type="button"
              className="tool tool--crayon"
              style={{ color }}
              aria-label={COLOR_LABELS[index]}
              aria-pressed={tool.color === index}
              onClick={() => onChange({ ...tool, color: index })}
            >
              <Crayon />
            </button>
          ),
      )}
      <button
        type="button"
        className="tool"
        aria-label={COLOR_LABELS[ERASER]}
        aria-pressed={tool.color === ERASER}
        onClick={() => onChange({ ...tool, color: ERASER })}
      >
        <EraserIcon />
      </button>
      {WIDTHS.map((width, index) => (
        <button
          key={width}
          type="button"
          className="tool"
          aria-label={WIDTH_LABELS[index]}
          aria-pressed={tool.width === index}
          onClick={() => onChange({ ...tool, width: index })}
        >
          <span className="tool__dot" style={{ width: 4 + index * 7, height: 4 + index * 7 }} />
        </button>
      ))}
      <button type="button" className="tool" aria-label="Desfazer" onClick={onUndo}>
        <UndoIcon />
      </button>
      <ConfirmButton className="tool" label="Limpar tudo" question="Limpar?" onConfirm={onClear}>
        <TrashIcon />
      </ConfirmButton>
    </div>
  );
}

const Crayon = () => (
  <svg viewBox="0 0 26 44" aria-hidden="true">
    <path d="M10.5 3.5c1.5-1.5 3.5-1.5 5 0L20 14v30H6V14Z" fill="currentColor" stroke="#232a45" strokeWidth="1.5" />
    <path d="M6 20c5 1.5 9 1.5 14 0M6 25c5 1.5 9 1.5 14 0" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.5" />
  </svg>
);
