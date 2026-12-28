import { RABISCO_ID, STOP_ID } from '@gamefamily/shared';
import { lazy } from 'react';
import { RabiscoSettingsForm } from './rabisco/SettingsForm';
import { StopSettingsForm } from './stop/SettingsForm';
import type { GameUi } from './types';

/** Para adicionar um jogo: uma pasta em games/ e uma entrada aqui. */
export const games: Record<string, GameUi> = {
  [RABISCO_ID]: { SettingsForm: RabiscoSettingsForm, GameScreen: lazy(() => import('./rabisco/RabiscoScreen')) },
  [STOP_ID]: { SettingsForm: StopSettingsForm, GameScreen: lazy(() => import('./stop/StopScreen')) },
};
