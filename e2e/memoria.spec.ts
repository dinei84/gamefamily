import type { Page } from '@playwright/test';
import { createRoom, expect, joinRoom, setting, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];
const card = (page: Page, position: number) => page.getByRole('button', { name: new RegExp(`^Carta ${position}\\b`) });

test('a maior mesa cabe inteira em qualquer tela, com cartas fáceis de tocar', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Ana', '/', 'Memória');
  await joinRoom(bia, 'Bia', code);
  await setting(ana, 'Pares', '20');
  await start(ana);
  for (const size of SIZES) {
    await ana.setViewportSize(size);
    await expect(card(ana, 1)).toBeInViewport({ ratio: 0.99 });
    await expect(card(ana, 40)).toBeInViewport({ ratio: 0.99 });
    const box = (await card(ana, 40).boundingBox())!;
    expect(box.width, `${size.width}x${size.height}`).toBeGreaterThanOrEqual(44);
    expect(await ana.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('Memória: do primeiro toque ao pódio, com a mesma mesa nos dois celulares', async ({ phone }) => {
  const pages = [await phone(), await phone()] as [Page, Page];
  const [ana, bia] = pages;
  const code = await createRoom(ana, 'Ana', '/', 'Memória');
  await joinRoom(bia, 'Bia', code);
  await setting(ana, 'Figuras', 'Diversos');
  await setting(ana, 'Pares', '6');
  await expect(bia.locator('.settings-summary')).toContainText('FigurasDiversosPares6');
  await start(ana);
  await expect(ana.getByRole('list', { name: 'Mesa' })).toBeVisible();

  const seen = new Map<number, string>();
  const done = new Set<number>();
  const all = Array.from({ length: 12 }, (_, index) => index + 1);
  const twin = (position: number) => all.find((other) => other !== position && !done.has(other) && seen.has(position) && seen.get(other) === seen.get(position));
  const flip = async (player: Page, position: number) => {
    await card(player, position).click();
    // Os dois veem a mesma figura na mesma posição.
    const figures: string[] = [];
    for (const page of pages) {
      await expect(card(page, position)).toHaveAccessibleName(/:/);
      figures.push((await card(page, position).getAttribute('aria-label'))!.split(': ')[1]!.split(',')[0]!);
    }
    expect(figures[0]).toBe(figures[1]);
    seen.set(position, figures[0]!);
  };

  while (done.size < 12) {
    const player = await Promise.any(pages.map((page) => page.locator('.memoria__status--mine').waitFor().then(() => page)));
    const open = all.filter((position) => !done.has(position));
    const first = open.find((position) => twin(position)) ?? open.find((position) => !seen.has(position))!;
    await flip(player, first);
    const second = twin(first) ?? open.find((position) => position !== first && !seen.has(position))!;
    await flip(player, second);
    if (seen.get(first) === seen.get(second)) {
      done.add(first).add(second);
      if (done.size < 12) await expect(player.getByText(`Pares ${done.size / 2}/6`)).toBeVisible();
    } else {
      await expect(player.getByRole('heading', { name: 'Não é par' })).toBeVisible();
      await expect(card(player, first)).toHaveAccessibleName(/fechada/);
    }
  }
  for (const page of pages) await expect(page.getByRole('heading', { name: /venceu!|Empate entre/ })).toBeVisible();
});
