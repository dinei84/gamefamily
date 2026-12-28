import { Component, type ReactNode } from 'react';
import { Message } from './ui';

/** Uma falha na tela do jogo não pode deixar a família olhando para uma página em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Message title="Algo deu errado nesta tela">
        <p>Seu lugar na sala está guardado.</p>
        <button className="button" onClick={() => window.location.reload()}>
          Recarregar e voltar
        </button>
      </Message>
    );
  }
}
