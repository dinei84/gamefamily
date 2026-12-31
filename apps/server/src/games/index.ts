import type { GameModule } from '../core/game';
import { impostor } from './impostor';
import { rabisco } from './rabisco';
import { stop } from './stop';

export const GAMES: GameModule[] = [rabisco, stop, impostor];
