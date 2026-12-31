import type { Page } from '@playwright/test';
import { board, drag, ink } from './support/drawing';
import { createRoom, expect, joinRoom, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];

const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('Desenho sem fio: frase, desenho, descrição, apresentação, votos e pódio', async ({ phone }) => {
  const names = ['Ana', 'Bia', 'Caio'];
  const pages = [await phone(), await phone(), await phone()];
  const [ana, bia, caio] = pages as [Page, Page, Page];
  const code = await createRoom(ana, 'Ana', '/', 'Desenho sem fio');
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await start(ana);

  await ana.getByRole('button', { name: 'Sortear' }).click();
  await expect(ana.getByRole('textbox')).not.toHaveValue('');
  await ana.getByRole('textbox').fill('frase da Ana');
  await bia.getByRole('textbox').fill('frase da Bia');
  await caio.getByRole('textbox').fill('frase do Caio');
  for (const page of pages) await page.getByRole('button', { name: 'Pronto' }).click();

  for (const page of pages) await expect(page.getByRole('heading', { name: /Desenhe: frase d/ })).toBeVisible();
  for (const size of SIZES) {
    await bia.setViewportSize(size);
    await expect(bia.getByRole('button', { name: 'Pronto' })).toBeInViewport({ ratio: 1 });
    await expect(board(bia)).toBeInViewport({ ratio: 0.99 });
    expect((await board(bia).boundingBox())!.width).toBeGreaterThanOrEqual(300);
    for (const tool of await bia.getByRole('toolbar').getByRole('button').all()) await tool.click({ trial: true });
    await expectNoSidewaysScroll(bia);
  }
  for (const page of pages) await drag(page, [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8]]);
  // Recarregar no meio devolve o desenho.
  await caio.reload();
  await expect.poll(() => ink(caio)).toBeGreaterThan(1);
  for (const page of pages) await page.getByRole('button', { name: 'Pronto' }).click();

  for (const page of pages) {
    await expect(page.getByLabel('O que é isto?')).toBeVisible();
    await expect.poll(() => ink(page)).toBeGreaterThan(1);
    await expect(page.locator('body')).not.toContainText('frase d');
  }
  // Teclado aberto: o desenho encolhe, o campo e o botão ficam.
  await ana.setViewportSize({ width: 360, height: 340 });
  await expect(ana.getByRole('button', { name: 'Pronto' })).toBeInViewport({ ratio: 1 });
  await expect(ana.getByRole('textbox')).toBeInViewport({ ratio: 1 });
  await ana.setViewportSize({ width: 360, height: 640 });
  for (const [i, page] of pages.entries()) {
    await page.getByRole('textbox').fill(`um raio de ${names[i]}`);
    await page.getByRole('button', { name: 'Pronto' }).click();
  }

  for (let book = 0; book < 3; book++) {
    await expect(caio.getByText(`${book + 1} de 3 · página 1 de 3`)).toBeVisible();
    await ana.getByRole('button', { name: 'Próxima página' }).click();
    for (const page of pages) {
      await expect(page.getByRole('heading', { name: / desenhou$/ })).toBeVisible();
      await expect.poll(() => ink(page)).toBeGreaterThan(1);
    }
    await ana.getByRole('button', { name: 'Próxima página' }).click();
    await expect(bia.getByRole('heading', { name: / escreveu$/ })).toBeVisible();
    await ana.getByRole('button', { name: 'Ir para o voto' }).click();
    for (const page of pages) {
      const option = page.getByRole('list', { name: 'Votação' }).getByRole('button').first();
      await option.click();
      await expectNoSidewaysScroll(page);
    }
    for (const page of pages) await expect(page.getByRole('heading', { name: /Os favoritos/ })).toBeVisible();
    await ana.getByRole('button', { name: book < 2 ? 'Próximo caderno' : 'Ver o pódio' }).click();
  }
  await expect(bia.locator('.podium__title')).toBeVisible();
});
