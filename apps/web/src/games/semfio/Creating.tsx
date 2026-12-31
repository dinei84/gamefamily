import { MAX_PHRASE_LENGTH, type SemfioAction, type SemfioView } from '@gamefamily/shared';
import { useEffect, useRef, useState } from 'react';
import { joinNames } from '../common/scores';
import type { DrawingController } from '../rabisco/drawing/controller';
import { Board } from '../rabisco/drawing/Board';
import type { Tool } from '../rabisco/drawing/useDrawInput';
import { Toolbar } from '../rabisco/Toolbar';
import { Sketch } from './Sketch';
import type { Drawings } from './SemfioScreen';

type Task = NonNullable<SemfioView['task']>;

interface CreatingProps {
  view: SemfioView;
  task: Task;
  online: boolean;
  send(action: SemfioAction): boolean;
}

const INITIAL_TOOL: Tool = { color: 0, width: 1 };

export function Waiting({ names, verb }: { names: string[]; verb: string }) {
  return names.length > 0 ? (
    <p className="semfio__waiting" role="status">
      {names.length === 1 ? 'Falta' : 'Faltam'} {verb}: {joinNames(names)}
    </p>
  ) : null;
}

export function Drawing({ view, task, online, send, drawing }: CreatingProps & { drawing: DrawingController }) {
  const [tool, setTool] = useState(INITIAL_TOOL);
  const [warned, setWarned] = useState(false);
  const phrase = task.given && 'text' in task.given ? task.given.text : '';
  const finish = () => {
    // Folha vazia o servidor recusaria sem dizer nada.
    const empty = drawing.model.strokes.length === 0;
    setWarned(empty);
    if (!empty) send({ type: 'ready', stepId: view.stepId, ready: true });
  };
  return (
    <div className="semfio__drawing">
      <h1 className="semfio__phrase">
        <small>Desenhe:</small> {phrase}
      </h1>
      <div className="semfio__fit">
        <Board controller={drawing} tool={task.ready ? undefined : tool} enabled={online && !task.ready} label="Sua folha de desenho" />
      </div>
      <div className="semfio__side">
        {task.ready ? (
          <Done view={view} online={online} send={send} />
        ) : (
          <>
            <Toolbar tool={tool} onChange={setTool} onUndo={() => online && drawing.undo()} onClear={() => online && drawing.clear()} />
            {warned && (
              <p className="semfio__warning" role="alert">
                Desenhe alguma coisa primeiro.
              </p>
            )}
            <button type="button" className="button" disabled={!online} onClick={finish}>
              Pronto
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface WritingProps extends CreatingProps {
  drawings: Drawings;
  /** Frase sorteada que acabou de chegar para esta etapa. */
  suggestion: string | null;
}

/** Abrir o caderno com uma frase ou descrever o desenho recebido. */
export function Writing({ view, task, online, send, drawings, suggestion }: WritingProps) {
  const { stepId } = view;
  // Daqui em diante vale o que está sendo digitado, não o eco do servidor.
  const [text, setText] = useState(task.text);
  const latest = useRef(text);
  latest.current = text;

  useEffect(() => {
    if (suggestion !== null) setText(suggestion);
  }, [suggestion]);

  // O que foi digitado sem conexão ainda não chegou ao servidor.
  const wasOffline = useRef(!online);
  useEffect(() => {
    if (online && wasOffline.current) send({ type: 'write', stepId, text: latest.current });
    wasOffline.current = !online;
  }, [online]);

  const write = (next: string) => {
    setText(next);
    send({ type: 'write', stepId, text: next });
  };
  const finish = () => {
    if (text.trim()) send({ type: 'ready', stepId, ready: true });
  };
  const given = task.given && 'author' in task.given ? task.given : null;

  return (
    <form
      className="semfio__writing"
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      {given === null && <h1>Abra o seu caderno com uma frase</h1>}
      {given && given.drawing !== null && (
        <div className="semfio__fit">
          <Sketch ops={drawings[given.drawing]} label="Desenho que você recebeu" />
        </div>
      )}
      {given && given.drawing === null && <p className="semfio__blank">{given.author} não desenhou. Invente o que era!</p>}
      {task.ready ? (
        <>
          <p className="semfio__mine">{text}</p>
          <Done view={view} online={online} send={send} />
        </>
      ) : (
        <>
          <label className="field">
            {given ? 'O que é isto?' : 'Quanto mais maluca, melhor'}
            <textarea
              rows={2}
              value={text}
              maxLength={MAX_PHRASE_LENGTH}
              enterKeyHint="done"
              placeholder={given ? '' : 'Ex.: um pinguim atrasado para o casamento'}
              onChange={(event) => write(event.target.value.replace(/\n/g, ' '))}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                finish();
              }}
            />
          </label>
          <div className="semfio__controls">
            {!given && (
              <button type="button" className="button button--quiet" disabled={!online} onClick={() => send({ type: 'suggest', stepId })}>
                Sortear
              </button>
            )}
            <button className="button" disabled={!online || !text.trim()}>
              Pronto
            </button>
          </div>
        </>
      )}
    </form>
  );
}

function Done({ view, online, send }: Pick<CreatingProps, 'view' | 'online' | 'send'>) {
  return (
    <div className="semfio__done">
      <Waiting names={view.waitingFor} verb="terminar" />
      <button type="button" className="button button--quiet button--small" disabled={!online} onClick={() => send({ type: 'ready', stepId: view.stepId, ready: false })}>
        Mexer mais um pouco
      </button>
    </div>
  );
}
