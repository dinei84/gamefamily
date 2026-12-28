import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ClientProvider } from './platform/ClientContext';
import { createSocket, RoomClient } from './platform/client';
import { codeFromLocation } from './platform/roomUrl';
import { loadTabSession } from './platform/session';
import { trackVisualViewport } from './platform/viewport';
import './styles/base.css';
import './styles/platform.css';

// Quem abre o convite de outra sala quer entrar nela, não voltar para a anterior.
const invitedTo = codeFromLocation(window.location);
const saved = loadTabSession();
const client = new RoomClient(createSocket(), saved && (!invitedTo || invitedTo === saved.code) ? saved : null);

trackVisualViewport();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void client.wake();
});
client.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClientProvider client={client}>
      <App />
    </ClientProvider>
  </StrictMode>,
);
