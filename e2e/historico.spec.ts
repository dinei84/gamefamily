import { chooseWord, createRoom, expect, guess, joinRoom, setting, start, test } from './support/fixtures';

test('partida terminada aparece no histórico, e o voltar do celular funciona', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Vovó Hilda');
  await joinRoom(bia, 'Tio Beto', code);
  await setting(ana, 'Rodadas', '1');
  await start(ana);
  await guess(bia, await chooseWord(ana));
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await guess(ana, await chooseWord(bia));
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await expect(bia.getByRole('heading', { name: /venceu!|Empate entre/ })).toBeVisible();

  // Do pódio, sem sair da sala: volta pelo botão, pelo celular ou quando outra partida começa.
  const shortcut = bia.getByRole('button', { name: 'Histórico e recordes' });
  const lastMatches = bia.getByRole('region', { name: 'Últimas partidas' });
  await shortcut.click();
  await expect(lastMatches.getByRole('listitem').filter({ hasText: 'Vovó Hilda' })).toContainText(/Tio Beto \d+/);
  await bia.getByRole('button', { name: 'Voltar' }).click();
  await expect(shortcut).toBeVisible();
  await shortcut.click();
  await expect(lastMatches).toBeVisible();
  await bia.goBack();
  await expect(shortcut).toBeVisible();
  await expect(bia).toHaveURL(new RegExp(`/sala/${code}$`));

  await bia.getByRole('button', { name: 'Sair' }).click();
  await bia.getByRole('button', { name: 'Sair mesmo?' }).click();
  await bia.getByRole('button', { name: 'Histórico e recordes' }).click();
  await expect(bia).toHaveURL(/\/historico$/);
  const matches = bia.getByRole('region', { name: 'Últimas partidas' });
  await expect(matches.getByRole('listitem').filter({ hasText: 'Vovó Hilda' })).toContainText(/Tio Beto \d+/);
  await expect(bia.getByRole('row').filter({ hasText: 'Tio Beto' })).toBeVisible();
  expect(await bia.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await bia.reload();
  await expect(matches).toBeVisible();
  await bia.goBack();
  await expect(bia.getByRole('button', { name: 'Abrir sala' })).toBeVisible();
});

test('histórico aberto no pódio dá lugar à próxima partida', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];
  const code = await createRoom(ana, 'Ana');
  await joinRoom(bia, 'Bia', code);
  await setting(ana, 'Rodadas', '1');
  await start(ana);
  await guess(bia, await chooseWord(ana));
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await guess(ana, await chooseWord(bia));
  await ana.getByRole('button', { name: 'Continuar agora' }).click();
  await bia.getByRole('button', { name: 'Histórico e recordes' }).click();
  await expect(bia.getByRole('heading', { name: 'Histórico e recordes' })).toBeVisible();
  await ana.getByRole('button', { name: 'Jogar de novo' }).click();
  await expect(bia.getByRole('heading', { name: 'Histórico e recordes' })).toBeHidden();
  await guess(bia, await chooseWord(ana));
});
