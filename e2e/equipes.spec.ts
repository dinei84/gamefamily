import { drag, expectSameDrawing } from './support/drawing';
import { chooseWord, createRoom, expect, guess, joinRoom, setting, start, test } from './support/fixtures';

test('equipes: trocar de lado, adversário só assiste e o acerto encerra a vez', async ({ phone }) => {
  const [ana, bia, caio, duda] = [await phone(), await phone(), await phone(), await phone()];
  const code = await createRoom(ana, 'Ana');
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await joinRoom(duda, 'Duda', code);
  await setting(ana, 'Modo', 'Equipes');

  // Entram alternados (Ana e Caio na A); Bia e Caio trocam de lado.
  await caio.getByRole('button', { name: 'Ir para a equipe B' }).click();
  await expect(ana.locator('.team--B .player')).toHaveCount(3);
  await expect(ana.getByRole('button', { name: 'Começar partida' })).toBeDisabled();
  await bia.getByRole('button', { name: 'Ir para a equipe A' }).click();
  await expect(ana.locator('.team--A .player__name')).toHaveText(['Ana', 'Bia']);
  await start(ana);

  const word = await chooseWord(ana);
  await drag(ana, [[0.2, 0.5], [0.8, 0.5], [0.5, 0.2]]);
  await expectSameDrawing(ana, [bia, caio, duda]);
  for (const rival of [caio, duda]) {
    await expect(rival.getByText('Vez da equipe A: só ela dá palpites agora.')).toBeVisible();
    await expect(rival.getByLabel('Seu palpite')).toHaveCount(0);
  }

  await guess(bia, word);
  for (const page of [ana, bia, caio, duda]) {
    await expect(page.getByText('A palavra era')).toBeVisible();
    await expect(page.locator('.team-chip--A')).toHaveText(/^A [1-9]\d*$/);
    await expect(page.locator('.team-chip--B')).toHaveText('B 0');
  }
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await expect(caio.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  await expect(ana.getByText('pela equipe B')).toBeVisible();
});
