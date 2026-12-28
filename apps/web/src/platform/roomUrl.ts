import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@gamefamily/shared';

/** Deixa só caracteres possíveis num código de sala. */
export function cleanCode(raw: string): string {
  return [...raw.toUpperCase()].filter((c) => ROOM_CODE_ALPHABET.includes(c)).join('').slice(0, ROOM_CODE_LENGTH);
}

export function codeFromLocation({ pathname, search }: { pathname: string; search: string }): string {
  const fromPath = /^\/sala\/([^/]+)\/?$/.exec(pathname)?.[1];
  const code = cleanCode(fromPath ?? new URLSearchParams(search).get('sala') ?? '');
  return code.length === ROOM_CODE_LENGTH ? code : '';
}

const isLoopback = (hostname: string) => /^(localhost|127\.|\[::1\])/.test(hostname);

/**
 * Endereço que os outros aparelhos conseguem abrir. Em localhost ele precisa vir do servidor;
 * null quando a máquina não está em nenhuma rede.
 */
export function shareUrl(code: string, location: { origin: string; hostname: string; port: string }, lanUrls: string[], dev = false): string | null {
  if (!isLoopback(location.hostname)) return `${location.origin}/sala/${code}`;
  if (!lanUrls[0]) return null;
  const url = new URL(`/sala/${code}`, lanUrls[0]);
  // Em desenvolvimento a página é servida pelo Vite, em outra porta.
  if (dev) url.port = location.port;
  return url.href;
}
