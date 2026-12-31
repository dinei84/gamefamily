import { IMPOSTOR_ID, RABISCO_ID, SEMFIO_ID, STOP_ID } from '@gamefamily/shared';
import { lazy } from 'react';
import { ImpostorSettingsForm } from './impostor/SettingsForm';
import { RabiscoSettingsForm } from './rabisco/SettingsForm';
import { SemfioSettingsForm } from './semfio/SettingsForm';
import { StopSettingsForm } from './stop/SettingsForm';
import type { GameUi } from './types';

/** Para adicionar um jogo: uma pasta em games/ e uma entrada aqui. */
export const games: Record<string, GameUi> = {
  [RABISCO_ID]: { SettingsForm: RabiscoSettingsForm, GameScreen: lazy(() => import('./rabisco/RabiscoScreen')) },
  [STOP_ID]: { SettingsForm: StopSettingsForm, GameScreen: lazy(() => import('./stop/StopScreen')) },
  [IMPOSTOR_ID]: { SettingsForm: ImpostorSettingsForm, GameScreen: lazy(() => import('./impostor/ImpostorScreen')) },
  [SEMFIO_ID]: { SettingsForm: SemfioSettingsForm, GameScreen: lazy(() => import('./semfio/SemfioScreen')) },
};
