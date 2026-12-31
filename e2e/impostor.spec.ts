import type { Page } from '@playwright/test';
import { createRoom, expect, joinRoom, setting, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];

/** Segura a carta de verdade, lê e solta. */
async function readCard(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Segure para ver sua carta' }).hover();
  await page.mouse.down();
  const text = await page.locator('.secret--open strong').innerText();
  await page.mouse.up();
  await expect(page.locator('.secret--open')).toHaveCount(0);
  return text;
}

test('Impostor: carta, dicas, votação, última chance e próxima rodada', async ({ phone }) => {
  const names = ['Ana', 'Bia', 'Caio'];
  const pages = [await phone(), await phone(), await phone()];
  const [ana, bia, caio] = pages as [Page, Page, Page];
  const code = await createRoom(ana, 'Ana', '/', 'Impostor');
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await setting(ana, 'Tema das palavras', 'Animais');
  await setting(ana, 'Voltas de dicas', '1');
  await expect(bia.locator('.settings-summary')).toContainText('Voltas de dicas1');
  await start(ana);

  const cards: string[] = [];
  for (const page of pages) cards.push(await readCard(page));
  const impostorAt = cards.indexOf('Você é o impostor');
  expect(cards.filter((card) => card === 'Você é o impostor')).toHaveLength(1);
  const words = cards.filter((_, index) => index !== impostorAt);
  expect(new Set(words).size).toBe(1);
  for (const page of pages) await page.getByRole('button', { name: 'Já vi' }).click();

  for (let turn = 0; turn < 3; turn++) {
    const name = await ana.locator('.order [aria-current]').innerText();
    const speaker = name === 'Você' ? ana : pages[names.indexOf(name)]!;
    for (const size of turn === 0 ? SIZES : []) {
      await speaker.setViewportSize(size);
      await expect(speaker.getByRole('button', { name: 'Já falei' })).toBeInViewport({ ratio: 1 });
      expect(await speaker.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
    await speaker.getByRole('button', { name: 'Já falei' }).click();
    await expect(speaker.getByRole('heading', { name: 'Sua vez!' })).toHaveCount(0);
    if (turn < 2) await expect(ana.locator('.order [aria-current]')).not.toHaveText(name);
  }
  await ana.getByRole('button', { name: 'Ir para a votação' }).click();

  const impostor = pages[impostorAt]!;
  const innocents = pages.filter((page) => page !== impostor);
  for (const page of innocents) await page.getByRole('list', { name: 'Votação' }).getByRole('button', { name: names[impostorAt]! }).click();
  await expect(innocents[0]!.getByText(`Falta votar: ${names[impostorAt]}`)).toBeVisible();
  await impostor.getByRole('list', { name: 'Votação' }).getByRole('button').first().click();

  await expect(impostor.getByRole('heading', { name: 'Pegaram você!' })).toBeVisible();
  await expect(impostor.locator('body')).not.toContainText(words[0]!);
  await impostor.getByLabel(/Qual era a palavra/).fill(words[0]!);
  await impostor.getByRole('button', { name: 'Dar o palpite' }).click();
  for (const page of pages) await expect(page.getByText(/Acertou e roubou os pontos/)).toBeVisible();
  await expect(ana.getByRole('list', { name: 'Pontos da rodada' })).toContainText(`${names[impostorAt]} +20`);

  await ana.getByRole('button', { name: 'Próxima rodada' }).click();
  await expect(caio.getByText('Rodada 2/5')).toBeVisible();
  await expect(caio.getByRole('heading', { name: 'Sua carta secreta' })).toBeVisible();
});
