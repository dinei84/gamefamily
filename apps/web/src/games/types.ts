import type { RoomView } from '@gamefamily/shared';
import type { ComponentType } from 'react';

export interface SettingsFormProps {
  settings: unknown;
  /** Só o anfitrião edita; os demais veem um resumo. */
  editable: boolean;
  onChange(settings: unknown): void;
}

/** Tudo o que a plataforma oferece à tela de um jogo. */
export interface GameScreenProps {
  view: unknown;
  room: RoomView;
  playerId: string;
  online: boolean;
  /** Agora, no relógio do servidor. */
  now(): number;
  /** false = sem conexão; nada foi enviado. */
  send(action: unknown): boolean;
  onStream(listener: (event: unknown) => void): () => void;
  onRestart(): void;
  onBackToLobby(): void;
  onLeave(): void;
}

export interface GameUi {
  SettingsForm: ComponentType<SettingsFormProps>;
  GameScreen: ComponentType<GameScreenProps>;
}
