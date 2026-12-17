type AuthErrorLike = { code?: string; status?: number; message?: string } | null | undefined;

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos.",
  USER_ALREADY_EXISTS: "Já existe uma conta com este e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com este e-mail.",
  PASSWORD_TOO_SHORT: "A senha é muito curta.",
  PASSWORD_TOO_LONG: "A senha é muito longa.",
  INVALID_EMAIL: "Informe um e-mail válido.",
  INVALID_SIGN_UP_INPUT: "Revise os dados do cadastro.",
};

/** Maps Better Auth client errors to user-facing Portuguese messages. */
export function getAuthErrorMessage(error: AuthErrorLike): string {
  if (error?.status === 429) {
    return "Muitas tentativas em pouco tempo. Aguarde um minuto e tente novamente.";
  }
  if (error?.code && MESSAGES[error.code]) {
    return MESSAGES[error.code];
  }
  return "Não foi possível concluir a operação. Tente novamente.";
}
