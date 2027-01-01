import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { TopActions } from '../src/games/common/TopActions';

test('sair do jogo: pergunta antes, e dá para desistir', async () => {
  const onExitGame = vi.fn();
  render(<TopActions host={{ inviteCode: 'ABCD', onExitGame }} onOpenScores={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sair do jogo' }));
  await userEvent.click(screen.getByRole('button', { name: 'Continuar jogando' }));
  expect(onExitGame).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Sair do jogo' }));
  await userEvent.click(screen.getByRole('button', { name: 'Encerrar para todos' }));
  expect(onExitGame).toHaveBeenCalledOnce();
});

test('quem não é anfitrião não encerra o jogo', () => {
  render(<TopActions host={null} onOpenScores={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Sair do jogo' })).toBeNull();
});
