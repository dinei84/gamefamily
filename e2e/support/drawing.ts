import { expect, type Page } from '@playwright/test';

/** Posição na folha, de 0 a 1. */
export type Point = [x: number, y: number];

export const board = (page: Page) => page.locator('.board');

const STEPS = 12;

/** Arrasta o dedo de verdade: toque → pointer events, com touch-action e captura valendo. */
export async function drag(page: Page, corners: Point[]): Promise<void> {
  const box = (await board(page).boundingBox())!;
  const at = ([x, y]: Point) => ({ x: box.x + x * box.width, y: box.y + y * box.height });
  const path = corners.flatMap((corner, i): Point[] => {
    const next = corners[i + 1];
    if (!next) return [corner];
    return Array.from({ length: STEPS }, (_, s) => [corner[0] + ((next[0] - corner[0]) * s) / STEPS, corner[1] + ((next[1] - corner[1]) * s) / STEPS]);
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(path[0]!)] });
  for (const point of path.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(point)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

const SIZE = 200;

/** O que se vê na folha, em RGB, numa resolução comum a todos os aparelhos. */
export function readPixels(page: Page): Promise<number[]> {
  return board(page).evaluate((element, size) => {
    const copy = document.createElement('canvas');
    copy.width = copy.height = size;
    const context = copy.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingQuality = 'high';
    for (const layer of element.querySelectorAll('canvas')) context.drawImage(layer, 0, 0, size, size);
    return [...context.getImageData(0, 0, size, size).data].filter((_, i) => i % 4 !== 3);
  }, SIZE);
}

/** Diferença de canal que o antialiasing das emendas não explica. */
const VISIBLE = 60;

/** Porcentagem da folha com cor visivelmente diferente. */
export function difference(a: number[], b: number[]): number {
  let different = 0;
  for (let i = 0; i < a.length; i += 3) {
    if ([0, 1, 2].some((c) => Math.abs(a[i + c]! - b[i + c]!) > VISIBLE)) different++;
  }
  return (different / (SIZE * SIZE)) * 100;
}

const blank = new Array<number>(SIZE * SIZE * 3).fill(255);
/** Porcentagem da folha coberta de tinta. */
export const ink = async (page: Page) => difference(await readPixels(page), blank);

export async function expectSameDrawing(drawer: Page, viewers: Page[], minInk = 1): Promise<void> {
  const original = await readPixels(drawer);
  expect(difference(original, blank), 'o desenhista vê o próprio desenho').toBeGreaterThan(minInk);
  for (const viewer of viewers) {
    await expect.poll(async () => difference(original, await readPixels(viewer)), { message: 'desenho igual ao do desenhista' }).toBeLessThan(0.05);
  }
}
