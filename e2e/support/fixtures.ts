import { test as base, expect, type BrowserContextOptions, type Page } from '@playwright/test';
import { PORT } from '../../playwright.config';
import { createNetwork } from './network';

interface Fixtures {
  /** Abre outro celular, com armazenamento próprio. */
  phone(options?: BrowserContextOptions): Promise<Page>;
  /** Uma rede que o teste pode derrubar. */
  network: Awaited<ReturnType<typeof createNetwork>>;
}

export const test = base.extend<Fixtures>({
  phone: async ({ browser, contextOptions }, use) => {
    const errors: string[] = [];
    const contexts: { close(): Promise<void> }[] = [];
    await use(async (options) => {
      const context = await browser.newContext({ ...contextOptions, ...options });
      contexts.push(context);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(String(error)));
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
    expect(errors, 'erros de JavaScript nas páginas').toEqual([]);
  },
  network: async ({}, use) => {
    const network = await createNetwork(PORT);
    await use(network);
    network.close();
  },
});
export { expect };

/** Abre a sala, já com o Rabisco escolhido, e devolve o código. */
export async function createRoom(page: Page, name: string, url = '/', game = 'Rabisco'): Promise<string> {
  await page.goto(url);
  await page.getByLabel('Seu nome').fill(name);
  await page.getByRole('button', { name: 'Abrir sala' }).click();
  await expect(page).toHaveURL(/\/sala\/[A-Z2-9]{4}$/);
  await pickGame(page, game);
  return page.url().slice(-4);
}

export async function pickGame(host: Page, game: string): Promise<void> {
  // O botão de rádio é invisível; quem recebe o toque é o cartão.
  await host.locator('.game-option', { hasText: game }).click();
  await expect(host.getByRole('radio', { name: game, exact: true })).toBeChecked();
}

/** Entra pelo link do convite. */
export async function joinRoom(page: Page, name: string, code: string, origin = ''): Promise<void> {
  await page.goto(`${origin}/sala/${code}`);
  await expect(page.getByLabel('Código da sala')).toHaveValue(code);
  await page.getByLabel('Seu nome').fill(name);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Quem está na sala/ })).toBeVisible();
}

/** Só muda na tela depois que o servidor confirma. */
export async function setting(host: Page, group: string, value: string): Promise<void> {
  const option = host.getByRole('group', { name: group }).getByRole('radio', { name: value, exact: true });
  await option.click();
  await expect(option).toBeChecked();
}

export const start = (host: Page) => host.getByRole('button', { name: 'Começar partida' }).click();

/** O desenhista escolhe uma palavra longa o bastante para existir um "quase". Devolve a palavra. */
export async function chooseWord(drawer: Page): Promise<string> {
  await expect(drawer.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  const words = await drawer.locator('.word-card strong').allInnerTexts();
  expect(words).toHaveLength(3);
  const index = words.findIndex((word) => word.length >= 5);
  await drawer.locator('.word-card').nth(Math.max(0, index)).click();
  await drawer.getByRole('button', { name: 'PRONTO!' }).click();
  await expect(drawer.locator('.prompt__word')).toContainText(words[Math.max(0, index)]!);
  return words[Math.max(0, index)]!;
}

export async function guess(page: Page, text: string): Promise<void> {
  await page.getByLabel('Seu palpite').fill(text);
  await page.getByLabel('Seu palpite').press('Enter');
}
