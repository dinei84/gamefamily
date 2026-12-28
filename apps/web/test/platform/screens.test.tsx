import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { ClientProvider } from '../../src/platform/ClientContext';
import { RoomClient } from '../../src/platform/client';
import { loadTabSession, saveSession } from '../../src/platform/session';
import { FakeSocket, fail, gameView, ok, roomView } from '../helpers';

const info = {
  games: [{ id: 'rabisco', name: 'Rabisco', description: 'Desenhe e adivinhe.', minPlayers: 2, maxPlayers: 16 }],
  lanUrls: ['http://192.168.0.5:3000'],
};

let socket: FakeSocket;
beforeEach(() => {
  socket = new FakeSocket();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => info })));
});

async function open(session = loadTabSession()) {
  const client = new RoomClient(socket.asSocket, session);
  const view = render(
    <ClientProvider client={client}>
      <App />
    </ClientProvider>,
  );
  await act(async () => socket.open());
  return { client, ...view };
}

const joined = (playerId: string) => {
  const session = { code: 'ABCD', playerId, token: `t-${playerId}`, name: playerId };
  socket.replies['room:resume'] = () => ok(session);
  return session;
};
const receive = (event: string, payload: unknown) => act(async () => socket.receive(event, payload));

describe('Home', () => {
  test('convite preenche o código e basta o nome para entrar', async () => {
    window.history.replaceState(null, '', '/sala/ABCD');
    socket.replies['room:join'] = () => ok({ code: 'ABCD', playerId: 'ana', token: 't' });
    await open();
    expect(screen.getByLabelText('Código da sala')).toHaveValue('ABCD');
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana{Enter}');
    expect(socket.sentOf('room:join')).toEqual([[{ name: 'Ana', code: 'ABCD' }]]);
  });

  test('lista os jogos do servidor e cria a sala', async () => {
    socket.replies['room:create'] = () => ok({ code: 'WXYZ', playerId: 'ana', token: 't' });
    await open();
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.click(await screen.findByRole('button', { name: 'Criar sala de Rabisco' }));
    expect(socket.sentOf('room:create')).toEqual([[{ name: 'Ana', gameId: 'rabisco' }]]);
    expect(window.location.pathname).toBe('/sala/WXYZ');
  });

  test('sem nome não envia e explica', async () => {
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Criar sala de Rabisco' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escreva seu nome');
    expect(socket.sentOf('room:create')).toEqual([]);
  });

  test('mostra o erro do servidor', async () => {
    socket.replies['room:join'] = () => fail('ROOM_NOT_FOUND', 'Não encontrei essa sala.');
    await open();
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('Código da sala'), 'abcd{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontrei essa sala.');
  });

  test('aba nova oferece voltar à sala, sem voltar sozinha', async () => {
    saveSession(joined('Ana'));
    sessionStorage.clear();
    await open();
    expect(socket.sentOf('room:resume')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para a sala ABCD como Ana' }));
    expect(socket.sentOf('room:resume')).toHaveLength(1);
  });
});

describe('Lobby', () => {
  test('anfitrião configura e inicia; o convite usa o endereço da rede', async () => {
    socket.replies['game:start'] = () => ok(null);
    socket.replies['room:configure'] = () => ok(null);
    await open(joined('ana'));
    await receive('room:state', roomView());
    expect(await screen.findByText(/^192\.168\.0\.5:\d*\/sala\/ABCD$/)).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Equipes' }));
    expect(socket.sentOf('room:configure')).toEqual([[{ gameId: 'rabisco', settings: { mode: 'teams', rounds: 2, drawSeconds: 90 } }]]);
    await userEvent.click(screen.getByRole('button', { name: 'Começar partida' }));
    expect(socket.sentOf('game:start')).toHaveLength(1);
  });

  test('explica por que não pode iniciar', async () => {
    await open(joined('ana'));
    await receive('room:state', roomView({ startBlockedReason: 'Falta mais uma pessoa.' }));
    expect(screen.getByText('Falta mais uma pessoa.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Começar partida' })).toBeDisabled();
  });

  test('quem não é anfitrião só vê as regras', async () => {
    await open(joined('bia'));
    await receive('room:state', roomView());
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Começar partida' })).toBeNull();
    expect(screen.getByText('90 s')).toBeVisible();
    expect(screen.getByText('Esperando Ana começar.')).toBeVisible();
  });

  test('em equipes, cada um troca a própria', async () => {
    socket.replies['room:team'] = () => ok(null);
    await open(joined('bia'));
    await receive('room:state', roomView({ usesTeams: true }));
    const teamA = screen.getByRole('heading', { name: 'Equipe A' }).parentElement!;
    expect(within(teamA).getByText('Ana')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Ir para a equipe A' }));
    expect(socket.sentOf('room:team')).toEqual([[{ team: 'A' }]]);
  });

  test('sair pede confirmação', async () => {
    await open(joined('bia'));
    await receive('room:state', roomView());
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(socket.sentOf('room:leave')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Sair mesmo?' }));
    expect(socket.sentOf('room:leave')).toHaveLength(1);
    expect(await screen.findByLabelText('Seu nome')).toBeVisible();
  });
});

test('queda de conexão avisa sem tirar a tela', async () => {
  await open(joined('bia'));
  await receive('room:state', roomView());
  await act(async () => socket.drop());
  expect(screen.getByText('Reconectando…')).toBeVisible();
  expect(screen.getByRole('heading', { name: /Sala/ })).toBeVisible();
});

test('sessão aberta em outro lugar oferece jogar aqui', async () => {
  await open(joined('bia'));
  await receive('room:state', roomView());
  await receive('session:replaced', undefined);
  await userEvent.click(screen.getByRole('button', { name: 'Jogar aqui' }));
  expect(socket.sentOf('room:resume')).toHaveLength(2);
  expect(screen.getByRole('heading', { name: /Sala/ })).toBeVisible();
});

test('com a partida em andamento abre a tela do jogo registrado', async () => {
  await open(joined('ana'));
  await receive('room:state', roomView({ status: 'playing' }));
  await receive('game:view', gameView());
  await waitFor(() => expect(screen.getByLabelText('Seu palpite')).toBeVisible());
});
