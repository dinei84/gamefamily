import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ServerClock } from '../../src/platform/clock';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const SKEW = 5000;

/** ping com atraso de ida e de volta, em ms */
const pingWith = (delays: [number, number][]) => {
  let call = 0;
  return async () => {
    const [up, down] = delays[Math.min(call++, delays.length - 1)]!;
    await new Promise((r) => setTimeout(r, up));
    const serverNow = Date.now() + SKEW;
    await new Promise((r) => setTimeout(r, down));
    return serverNow;
  };
};

const errorOf = (clock: ServerClock) => Math.abs(clock.now() - (Date.now() + SKEW));

test('usa a amostra de menor ida e volta, ignorando as que pegaram fila', async () => {
  const clock = new ServerClock(pingWith([[2, 180], [3, 3], [150, 2], [2, 90], [4, 40]]));
  const done = clock.sync();
  await vi.runAllTimersAsync();
  await done;
  expect(errorOf(clock)).toBe(0);
});

test('depois de reset, uma amostra pior substitui a antiga', async () => {
  let skew = 0;
  const clock = new ServerClock(async () => Date.now() + skew);
  void clock.sync();
  await vi.runAllTimersAsync();
  skew = 700;
  clock.reset();
  void clock.sync();
  await vi.runAllTimersAsync();
  expect(clock.now() - Date.now()).toBe(700);
});

test('resposta de antes do reset é descartada', async () => {
  const clock = new ServerClock(pingWith([[10, 10]]));
  void clock.sync();
  clock.reset();
  await vi.runAllTimersAsync();
  expect(clock.now()).toBe(Date.now());
});

test('falha de rede mantém a última estimativa', async () => {
  let online = true;
  const clock = new ServerClock(async () => {
    if (!online) throw new Error('offline');
    return Date.now() + SKEW;
  });
  void clock.sync();
  await vi.runAllTimersAsync();
  online = false;
  await clock.sync();
  expect(errorOf(clock)).toBe(0);
});
