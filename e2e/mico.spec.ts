import type { Page } from '@playwright/test';
import { createRoom, expect, joinRoom, setting, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];
const neighbor = (page: Page) => page.locator('.mico__table button');
const myTurn = (pages: Page[]) => Promise.any(pages.map((page) => page.locator('.mico__status--mine').waitFor().then(() => page)));

test('Mico: da distribuição ao pódio, com as duas mãos cabendo em qualquer tela', async ({ phone }) => {
  // Cada puxada fica 2 s à vista, e o número de jogadas é sorteado.
  test.slow();
  const pages = [await phone(), await phone()];
  const [ana, bia] = pages as [Page, Page];
  const code = await createRoom(ana, 'Ana', '/', 'Mico');
  await joinRoom(bia, 'Bia', code);
  await setting(ana, 'Rodadas', '1');
  await expect(bia.locator('.settings-summary')).toContainText('Rodadas1');
  await setting(ana, 'Intervalo entre rodadas', '30 s');
  await start(ana);
  for (const page of pages) await expect(page.getByRole('heading', { name: 'Cartas na mesa' })).toBeVisible();

  const first = await myTurn(pages);
  for (const size of SIZES) {
    await first.setViewportSize(size);
    for (const card of [neighbor(first).first(), neighbor(first).last(), first.locator('.mico__hand li').last()]) await expect(card).toBeInViewport({ ratio: 0.99 });
    expect((await neighbor(first).last().boundingBox())!.width, `${size.width}x${size.height}`).toBeGreaterThanOrEqual(44);
    expect(await first.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }

  // Na pausa, as duas telas param, e o convidado não tem como retomar.
  await ana.getByRole('button', { name: 'Pausar o jogo' }).click();
  await expect(bia.getByRole('heading', { name: 'Jogo pausado' })).toBeVisible();
  await expect(bia.getByRole('button', { name: 'Continuar o jogo' })).toHaveCount(0);
  await ana.getByRole('button', { name: 'Continuar o jogo' }).click();

  const over = ana.locator('.mico--result');
  while (!(await over.isVisible())) {
    const player = await Promise.race([myTurn(pages), over.waitFor().then(() => null)]);
    if (!player) break;
    await neighbor(player).first().click();
    await expect(player.locator('.mico__status--mine')).toHaveCount(0);
  }
  for (const page of pages) await expect(page.getByRole('heading', { name: /pagou o mico!/ })).toBeVisible();
  await ana.getByRole('button', { name: 'Ver o pódio' }).click();
  for (const page of pages) await expect(page.getByRole('heading', { name: /venceu!|Empate entre/ })).toBeVisible();
});
