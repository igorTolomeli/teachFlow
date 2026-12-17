export const routes = {
  signIn: "/entrar",
  signUp: "/cadastro",
  onboarding: "/onboarding",
  dashboard: "/painel",
  account: "/conta",
} as const;

/**
 * Accepts only same-origin relative paths for post-login redirects,
 * preventing open redirects such as `//evil.com` or `https://evil.com`.
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback: string = routes.dashboard,
) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}
