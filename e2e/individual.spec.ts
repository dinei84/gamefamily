import { drag, expectSameDrawing, ink } from './support/drawing';
import { chooseWord, createRoom, expect, guess, joinRoom, setting, start, test } from './support/fixtures';

test('três celulares: criar, entrar, desenhar, adivinhar e passar a vez', async ({ phone }) => {
  const [ana, bia, caio] = [await phone(), await phone(), await phone()];
  const code = await createRoom(ana, 'Ana');
  await expect(ana.getByRole('button', { name: 'Começar partida' })).toBeDisabled();
  await joinRoom(bia, 'Bia', code);
  await joinRoom(caio, 'Caio', code);
  await expect(ana.getByRole('heading', { name: 'Quem está na sala (3)' })).toBeVisible();
  await start(ana);

  await expect(bia.getByRole('heading', { name: 'Ana está escolhendo a palavra' })).toBeVisible();
  const word = await chooseWord(ana);

  // Toque, troca de cor e espessura, desfazer: tudo o que muda a folha chega igual aos outros.
  await drag(ana, [[0.2, 0.2], [0.8, 0.3], [0.5, 0.8], [0.2, 0.2]]);
  await ana.getByRole('button', { name: 'Vermelho' }).click();
  await ana.getByRole('button', { name: 'Ponta grossa', exact: true }).click();
  await drag(ana, [[0.1, 0.9], [0.9, 0.9]]);
  await expectSameDrawing(ana, [bia, caio], 3);
  const before = await ink(ana);
  await ana.getByRole('button', { name: 'Desfazer' }).click();
  expect(await ink(ana)).toBeLessThan(before - 1);
  await expectSameDrawing(ana, [bia, caio]);

  // A palavra não vaza para quem adivinha.
  await expect(bia.locator('.mask')).toBeVisible();
  await expect(bia.locator('body')).not.toContainText(word);

  await guess(bia, 'zzzzzz');
  await expect(bia.getByText('Ainda não. Tente outra!')).toBeVisible();
  await expect(caio.getByLabel('Palpites')).toContainText('Bia zzzzzz');

  const almost = word.slice(0, -1);
  await guess(bia, almost);
  await expect(bia.getByText('Quase! Está muito perto.')).toBeVisible();

  await guess(bia, word.toUpperCase());
  await expect(bia.getByText(/Você acertou! \+\d+\. Agora/)).toBeVisible();
  // Nem a tela de quem acertou mostra a palavra: dá para espiar o celular do vizinho.
  await expect(bia.locator('.mask')).toBeVisible();
  await expect(bia.locator('body')).not.toContainText(word);
  for (const page of [ana, caio]) await expect(page.locator('.celebration')).toContainText('Bia acertou!');
  await expect(ana.getByLabel('Placar ao vivo').getByRole('listitem').first()).toContainText('Bia');
  // Chegou depois do "quase": se ele fosse público, já estaria aqui.
  await expect(caio.getByLabel('Palpites')).toContainText('Bia acertou!');
  await expect(caio.getByLabel('Palpites').getByRole('listitem')).toHaveCount(2);

  await guess(caio, word);
  for (const page of [ana, bia, caio]) {
    await expect(page.getByText('A palavra era')).toBeVisible();
    await expect(page.locator('.prompt__word')).toHaveText(word);
    await expect(page.getByRole('list', { name: 'Pontos do turno' }).getByRole('listitem')).toHaveCount(3);
  }
  await expectSameDrawing(ana, [bia, caio]);

  // Só o anfitrião adianta a próxima vez.
  await expect(bia.getByRole('button', { name: 'Continuar agora' })).toHaveCount(0);
  await ana.getByRole('button', { name: 'Continuar agora' }).click();

  // Próxima vez: folha em branco e placar somado.
  await expect(bia.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  await expect(ana.getByRole('heading', { name: 'Bia está escolhendo a palavra' })).toBeVisible();
  const totals = await ana.locator('.score__total').allInnerTexts();
  expect(totals.map(Number).every((points) => points > 0)).toBe(true);
  await chooseWord(bia);
  await expect(caio.getByLabel('Desenho de Bia')).toBeVisible();
  expect(await ink(caio)).toBe(0);
});

test('partida mínima chega ao pódio e recomeça', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Ana');
  await joinRoom(bia, 'Bia', code);
  await setting(ana, 'Rodadas', '1');
  await setting(ana, 'Tema das palavras', 'Animais');
  await expect(bia.locator('.settings-summary')).toContainText('Rodadas1');
  await start(ana);

  const word = await chooseWord(ana);
  await expect(bia.locator('.drawer-notice')).toContainText('Ana está desenhando!');
  await expect(bia.locator('.prompt')).toContainText('Animais');
  await guess(bia, word);
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await guess(ana, await chooseWord(bia));
  await ana.getByRole('button', { name: 'Continuar agora' }).click();

  for (const page of [ana, bia]) {
    await expect(page.getByRole('heading', { name: /venceu!|Empate entre/ })).toBeVisible();
    await expect(page.locator('.score')).toHaveCount(2);
  }
  await expect(bia.getByText('O anfitrião escolhe o próximo jogo.')).toBeVisible();
  await ana.getByRole('button', { name: 'Jogar de novo' }).click();
  await expect(ana.getByRole('heading', { name: 'Sua vez!' })).toBeVisible();
  await expect(bia.locator('.score__total')).toHaveText(['0', '0']);
});
