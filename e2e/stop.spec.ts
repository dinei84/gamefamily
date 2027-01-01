import type { Page } from '@playwright/test';
import { createRoom, expect, joinRoom, pickGame, setting, start, test } from './support/fixtures';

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
  const code = await createRoom(ana, 'Ana');
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await pickGame(ana, 'Stop');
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
  await expect(bia.getByText('Falta votar: Caio')).toBeVisible();
  await expect(bia.getByRole('timer')).toHaveCount(0);
  await expect(ana.getByRole('button', { name: 'Esperando os votos' })).toBeDisabled();
  await caio.getByRole('button', { name: 'Não vale' }).click();
  for (const page of [ana, bia, caio]) await expect(page.getByText('Votação concluída: palavra anulada')).toBeVisible();
  await expect(bia.getByText('Sua palavra está em votação')).toHaveCount(0);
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

test('uma sala, vários jogos: convite no meio, pausa e troca de jogo', async ({ phone }) => {
  const [ana, bia, caio] = [await phone(), await phone(), await phone()];
  await ana.goto('/');
  await ana.getByLabel('Seu nome').fill('Ana');
  await ana.getByRole('button', { name: 'Abrir sala' }).click();
  await expect(ana.getByText('Escolha um jogo para começar.')).toBeVisible();
  const code = ana.url().slice(-4);
  await joinRoom(bia, 'Bia', code);
  await expect(bia.getByText('Ana está escolhendo o jogo.')).toBeVisible();
  await pickGame(ana, 'Stop');
  await start(ana);

  // Com a partida andando, o anfitrião mostra o QR e outra pessoa entra jogando.
  await expect(ana.locator('.stop__field').first()).toBeVisible();
  await ana.getByRole('button', { name: 'Convidar para a sala' }).click();
  const invite = ana.getByRole('dialog', { name: 'Convidar' });
  await expect(invite.locator('.lobby__qr svg')).toBeInViewport({ ratio: 1 });
  await expect(invite.locator('.lobby__url')).toContainText(`/sala/${code}`);
  await ana.getByRole('button', { name: 'Fechar' }).click();
  await expect(bia.getByRole('button', { name: 'Convidar para a sala' })).toHaveCount(0);
  await caio.goto(`/sala/${code}`);
  await caio.getByLabel('Seu nome').fill('Caio');
  await caio.getByRole('button', { name: 'Entrar' }).click();
  await expect(caio.locator('.stop__field').first()).toBeVisible();

  await fillAll(caio, 'caio');
  await caio.getByRole('button', { name: 'STOP!' }).click();
  await ana.getByRole('button', { name: 'Pausar' }).click();
  for (const page of [ana, bia, caio]) {
    await expect(page.getByText(/Conferência pausada/)).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
  }
  await bia.getByRole('button', { name: 'Contestar a resposta de Caio' }).click();
  await expect(ana.getByRole('button', { name: 'Esperando os votos' })).toBeDisabled();
  await ana.getByRole('button', { name: 'Vale', exact: true }).click();
  await expect(caio.getByText('Votação concluída: a palavra vale')).toBeVisible();
  await ana.getByRole('button', { name: 'Play' }).click();
  await expect(bia.getByText('2 de 6')).toBeVisible();
  await expect(bia.getByRole('timer')).toBeVisible();

  // Outro jogo, na mesma sala e com as mesmas pessoas.
  await expect(caio.getByRole('button', { name: 'Sair do jogo' })).toHaveCount(0);
  await ana.getByRole('button', { name: 'Sair do jogo' }).click();
  await ana.getByRole('button', { name: 'Encerrar para todos' }).click();
  await expect(caio.getByRole('heading', { name: 'Quem está na sala (3)' })).toBeVisible();
  await pickGame(ana, 'Rabisco');
  await start(ana);
  await expect(ana.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
});
