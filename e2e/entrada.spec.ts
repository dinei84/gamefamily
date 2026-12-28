import { createRoom, expect, joinRoom, test } from './support/fixtures';

test('sala inexistente e nome repetido explicam o problema e deixam corrigir', async ({ phone }) => {
  const [ana, bia] = [await phone(), await phone()];

  // O código é aleatório: ZZZZ existir seria uma chance em 900 mil.
  await bia.goto('/sala/ZZZZ');
  await bia.getByLabel('Seu nome').fill('ana');
  await bia.getByRole('button', { name: 'Entrar' }).click();
  await expect(bia.getByRole('alert')).toHaveText('Sala não encontrada. Confira o código.');

  const code = await createRoom(ana, 'Ana');
  await bia.getByLabel('Código da sala').fill(code.toLowerCase());
  await bia.getByRole('button', { name: 'Entrar' }).click();
  await expect(bia.getByRole('alert')).toHaveText('Já existe alguém com esse nome na sala. Escolha outro.');
  await expect(ana.getByRole('heading', { name: 'Quem está na sala (1)' })).toBeVisible();

  await joinRoom(bia, 'Bia', code);
  await expect(ana.getByRole('heading', { name: 'Quem está na sala (2)' })).toBeVisible();
});
