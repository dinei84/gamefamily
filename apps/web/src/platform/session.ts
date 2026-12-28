import type { PlayerSession } from '@gamefamily/shared';

export interface SavedSession extends PlayerSession {
  name: string;
}

const TAB_KEY = 'gamefamily:session';
const DEVICE_KEY = 'gamefamily:last-session';
const NAME_KEY = 'gamefamily:name';

// O armazenamento pode estar bloqueado (aba anônima, política do navegador): o jogo segue sem ele.
function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string | null): void {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    /* sem armazenamento */
  }
}

const tab = () => window.sessionStorage;
const device = () => window.localStorage;

function parse(raw: string | null): SavedSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SavedSession>;
    const valid = [value.code, value.playerId, value.token, value.name].every((v) => typeof v === 'string' && v !== '');
    return valid ? (value as SavedSession) : null;
  } catch {
    return null;
  }
}

/** Sessão desta aba: retomada sozinha ao recarregar. */
export const loadTabSession = () => parse(read(tab, TAB_KEY));
/** Última sessão deste aparelho: só oferecida, para permitir várias abas no mesmo computador. */
export const loadDeviceSession = () => parse(read(device, DEVICE_KEY));

export function saveSession(session: SavedSession): void {
  const raw = JSON.stringify(session);
  write(tab, TAB_KEY, raw);
  write(device, DEVICE_KEY, raw);
}

export const forgetTabSession = () => write(tab, TAB_KEY, null);

export function forgetSession(session: SavedSession): void {
  if (loadTabSession()?.token === session.token) forgetTabSession();
  // Outra aba pode ter gravado a sessão dela por cima; essa não é nossa para apagar.
  if (loadDeviceSession()?.token === session.token) write(device, DEVICE_KEY, null);
}

export const loadName = () => read(device, NAME_KEY) ?? '';
export const saveName = (name: string) => write(device, NAME_KEY, name);
