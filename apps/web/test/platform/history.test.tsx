import type { HistoryView } from '@gamefamily/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { History } from '../../src/platform/History';

const info = { games: [['stop', 'Stop'], ['rabisco', 'Rabisco'], ['impostor', 'Impostor']].map(([id, name]) => ({ id, name, description: '', minPlayers: 2, maxPlayers: 16 })), lanUrls: [] };
const history: HistoryView = {
  durable: true,
  matches: [
    { id: '2', gameId: 'rabisco', finishedAt: 2000, teamScores: { A: 300, B: 100 }, players: [{ name: 'Ana', team: 'A', score: 300, won: true }, { name: 'Bia', team: 'B', score: 100, won: false }] },
    { id: '1', gameId: 'stop', finishedAt: 1000, teamScores: null, players: [{ name: 'Bia', team: null, score: 80, won: true }, { name: 'ana', team: null, score: 50, won: false }] },
  ],
  stats: [
    { key: 'ana', name: 'Ana', gameId: 'rabisco', played: 1, wins: 1, best: null },
    { key: 'bia', name: 'Bia', gameId: 'rabisco', played: 1, wins: 0, best: null },
    { key: 'ana', name: 'ana', gameId: 'stop', played: 3, wins: 1, best: 50 },
    { key: 'bia', name: 'Bia', gameId: 'stop', played: 3, wins: 2, best: 80 },
  ],
};

let reply: () => unknown;
beforeEach(() => {
  reply = () => ({ ok: true, json: async () => history });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/api/info' ? { ok: true, json: async () => info } : reply())));
});
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((row) => row.textContent);

test('soma as vitórias de todos os jogos e filtra por jogo', async () => {
  render(<History onBack={vi.fn()} />);
  await screen.findByRole('table');
  expect(rows()).toEqual(['Ana24', 'Bia24']);
  expect(screen.getByText('Venceu: Ana')).toBeVisible();
  expect(screen.getByText('Equipe A, 300: Ana')).toBeVisible();
  expect(screen.getByText('Bia 80, ana 50')).toBeVisible();
  await screen.findByRole('option', { name: 'Stop' });
  await userEvent.selectOptions(screen.getByLabelText('Jogo'), 'Stop');
  expect(rows()).toEqual(['Bia23', 'ana13']);
  expect(screen.getByRole('region', { name: 'Maior pontuação em uma partida' })).toHaveTextContent('Stop80 · Bia');
  expect(screen.queryByText('Equipe A, 300: Ana')).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText('Jogo'), 'Rabisco');
  expect(screen.queryByRole('region', { name: 'Maior pontuação em uma partida' })).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText('Jogo'), 'Impostor');
  expect(screen.getByText('Nenhuma partida terminada deste jogo.')).toBeVisible();
});

test('vazio e sem banco: explica as duas coisas', async () => {
  reply = () => ({ ok: true, json: async () => ({ durable: false, matches: [], stats: [] }) });
  render(<History onBack={vi.fn()} />);
  expect(await screen.findByText(/Nenhuma partida terminada ainda/)).toBeVisible();
  expect(screen.getByText(/só até o GameFamily ser fechado/)).toBeVisible();
});

test('falha: deixa tentar de novo', async () => {
  reply = () => ({ ok: false, status: 503 });
  render(<History onBack={vi.fn()} />);
  await screen.findByRole('alert');
  reply = () => ({ ok: true, json: async () => history });
  await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(await screen.findByRole('table')).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});
