import type { Page } from '@playwright/test';
import { expect, joinRoom, setting, start, test } from './support/fixtures';

const SIZES = [
  { width: 360, height: 640 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];

async function fillAll(page: Page, suffix: string): Promise<void> {
  const letter = await page.locator('.stop__letter').innerText();
  const fields = page.locator('.stop__field input');
  for (let i = 0; i < (await fields.count()); i++) await fields.nth(i).fill(`${letter}${suffix}${i}`);
}

test('Stop: trocar de jogo no lobby, escrever, parar, contestar e votar', async ({ phone }) => {
  const [ana, bia, caio] = [await phone(), await phone(), await phone()];
  await ana.goto('/');
  await ana.getByLabel('Seu nome').fill('Ana');
  await ana.getByRole('button', { name: 'Criar sala de Rabisco' }).click();
  await expect(ana).toHaveURL(/\/sala\/[A-Z2-9]{4}$/);
  const code = ana.url().slice(-4);
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await ana.getByLabel('Trocar de jogo').selectOption('Stop');
  await setting(ana, 'Rodadas', '3');
  await expect(bia.locator('.settings-summary')).toContainText('Rodadas3');
  await start(ana);

  await expect(bia.getByRole('button', { name: 'Faltam 6' })).toBeDisabled();
  for (const size of SIZES) {
    await bia.setViewportSize(size);
    await expect(bia.getByRole('button', { name: 'Faltam 6' })).toBeInViewport({ ratio: 1 });
    expect(await bia.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }

  await fillAll(bia, 'bia');
  await expect(ana.getByLabel('Andamento')).toContainText('Bia 6/6');
  await expect(ana.locator('body')).not.toContainText('bia0');
  await bia.getByRole('button', { name: 'STOP!' }).click();
  await expect(ana.getByText('Bia pediu STOP!')).toBeVisible();
  await ana.locator('.stop__field input').first().fill(`${await ana.locator('.stop__letter').innerText()}ana`);

  // Duas pessoas podem votar: um voto só não anula.
  await ana.getByRole('button', { name: 'Contestar a resposta de Bia' }).click();
  await expect(caio.getByRole('group', { name: 'Votação sobre a resposta de Bia' })).toContainText('1 de 2 votos para anular');
  await expect(bia.getByText('Sua palavra está em votação')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Esperando os votos' })).toBeDisabled();
  await caio.getByRole('button', { name: 'Não vale' }).click();
  for (const page of [ana, bia, caio]) await expect(page.getByText('anulada pela votação')).toBeVisible();
  await expect(ana.locator('.answer').first().locator('.answer__points')).toHaveText('+15');

  for (let category = 0; category < 6; category++) {
    await expect(ana.getByText(`${category + 1} de 6`)).toBeVisible();
    await ana.getByRole('button', { name: 'Continuar' }).click();
  }
  await expect(caio.getByRole('heading', { name: 'Placar da rodada 1' })).toBeVisible();
  await expect(caio.locator('.score').first()).toContainText('Bia');
  await expect(caio.locator('.score__total').first()).toHaveText('75');
  await ana.getByRole('button', { name: 'Próxima letra' }).click();
  await expect(caio.getByRole('heading', { name: 'A letra é…' })).toBeVisible();
});
