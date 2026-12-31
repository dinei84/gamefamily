import type { GameModule } from '../core/game';
import { impostor } from './impostor';
import { memoria } from './memoria';
import { rabisco } from './rabisco';
import { semfio } from './semfio';
import { stop } from './stop';

export const GAMES: GameModule[] = [rabisco, stop, impostor, semfio, memoria];
