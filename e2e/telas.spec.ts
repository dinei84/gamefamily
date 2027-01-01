import type { Locator, Page } from '@playwright/test';
import { board } from './support/drawing';
import { chooseWord, createRoom, expect, joinRoom, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];

const expectNoSidewaysScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

/** Inteiro na tela e sem nada por cima. */
async function expectUsable(control: Locator): Promise<void> {
  await expect(control).toBeInViewport({ ratio: 0.99 });
  await control.click({ trial: true });
}

test('controles do desenho cabem em qualquer tela', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Ana Carolina Lima');
  await joinRoom(bia, 'Bia', code);
  for (const size of SIZES) {
    await ana.setViewportSize(size);
    await expectNoSidewaysScroll(ana);
    await expectUsable(ana.getByRole('button', { name: 'Começar partida' }));
  }
  await start(ana);
  await chooseWord(ana);

  for (const size of SIZES) {
    await test.step(`${size.width}x${size.height}`, async () => {
      for (const page of [ana, bia]) {
        await page.setViewportSize(size);
        await expectNoSidewaysScroll(page);
        await expectUsable(page.getByRole('button', { name: 'Ver placar e opções' }));
        await expectUsable(page.getByRole('button', { name: 'Como se joga' }));
        if (page === ana) await expectUsable(page.getByRole('button', { name: 'Sair do jogo' }));
        await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 });
        const sheet = (await board(page).boundingBox())!;
        expect(sheet.width).toBeGreaterThanOrEqual(300);
        expect(Math.abs(sheet.width - sheet.height)).toBeLessThan(1);
        await expect(board(page)).toBeInViewport({ ratio: 0.99 });
      }
      await expect(ana.locator('.prompt__word')).toBeInViewport({ ratio: 1 });
      const tools = ana.getByRole('toolbar').getByRole('button');
      await expect(tools).toHaveCount(16);
      for (const tool of await tools.all()) await expectUsable(tool);
      await expect(bia.locator('.mask')).toBeInViewport({ ratio: 1 });
      await expectUsable(bia.getByLabel('Seu palpite'));
      await expectUsable(bia.getByRole('button', { name: 'Enviar palpite' }));
    });
  }

  await test.step('teclado aberto', async () => {
    await bia.setViewportSize({ width: 360, height: 340 });
    await expectNoSidewaysScroll(bia);
    await expect(bia.locator('.mask')).toBeInViewport({ ratio: 1 });
    await expect(board(bia)).toBeInViewport({ ratio: 0.99 });
    expect((await board(bia).boundingBox())!.width).toBeGreaterThanOrEqual(180);
    await expectUsable(bia.getByLabel('Seu palpite'));
  });
});
