import { IMPOSTOR_ID, MEMORIA_ID, MICO_ID, RABISCO_ID, SEMFIO_ID, STOP_ID } from '@gamefamily/shared';
import { lazy } from 'react';
import { ImpostorSettingsForm } from './impostor/SettingsForm';
import { MemoriaSettingsForm } from './memoria/SettingsForm';
import { MicoSettingsForm } from './mico/SettingsForm';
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
  [MEMORIA_ID]: { SettingsForm: MemoriaSettingsForm, GameScreen: lazy(() => import('./memoria/MemoriaScreen')) },
  [MICO_ID]: { SettingsForm: MicoSettingsForm, GameScreen: lazy(() => import('./mico/MicoScreen')) },
};
