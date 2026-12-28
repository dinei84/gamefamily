import { drag, expectSameDrawing } from './support/drawing';
import { chooseWord, createRoom, expect, guess, joinRoom, start, test } from './support/fixtures';

test('recarregar no meio do desenho devolve o lugar e o desenho inteiro', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Ana');
  await joinRoom(bia, 'Bia', code);
  await start(ana);
  const word = await chooseWord(ana);
  await drag(ana, [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8]]);
  await expectSameDrawing(ana, [bia]);

  await bia.reload();
  await expect(bia.getByLabel('Seu palpite')).toBeVisible();
  await expectSameDrawing(ana, [bia]);

  await ana.reload();
  await expect(ana.locator('.prompt__word')).toContainText(word);
  await expectSameDrawing(bia, [ana]);
  await drag(ana, [[0.2, 0.8], [0.5, 0.5]]);
  await expectSameDrawing(ana, [bia]);
  await guess(bia, word);
  await expect(ana.getByText('A palavra era')).toBeVisible();
});

test('a rede cai no meio do desenho e volta', async ({ phone, network }) => {
  const [ana, bia, caio] = [await phone(), await phone(), await phone()];
  const code = await createRoom(ana, 'Ana', network.url);
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code, network.url);
  await start(ana);
  const word = await chooseWord(ana);
  await drag(ana, [[0.2, 0.2], [0.8, 0.2]]);
  await expectSameDrawing(ana, [bia, caio]);

  // Cai a rede da desenhista e a de um dos que assistem.
  network.cut();
  await expect(ana.getByText('Reconectando…')).toBeVisible();
  await expect(caio.getByText('Reconectando…')).toBeVisible();
  await drag(ana, [[0.2, 0.9], [0.8, 0.9]]); // sem conexão a folha não aceita traço que ninguém veria
  await guess(caio, word); // nem o palpite se perde
  await expect(caio.getByLabel('Seu palpite')).toHaveValue(word);
  await expectSameDrawing(bia, [ana]);

  network.restore();
  await expect(ana.getByText('Reconectando…')).toBeHidden();
  await expect(caio.getByText('Reconectando…')).toBeHidden();
  await drag(ana, [[0.5, 0.3], [0.5, 0.9]]);
  await expectSameDrawing(ana, [bia, caio], 2);
  await caio.getByLabel('Seu palpite').press('Enter');
  await expect(caio.getByText(/Agora é só assistir/)).toBeVisible();
});
