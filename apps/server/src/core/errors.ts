import type { ErrorCode } from '@gamefamily/shared';

/** Erro esperado, com mensagem pronta para o usuário. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
