export const routes = {
  signIn: "/entrar",
  signUp: "/cadastro",
  onboarding: "/onboarding",
  dashboard: "/painel",
  account: "/conta",
  students: "/alunos",
  newStudent: "/alunos/novo",
  classes: "/turmas",
  newClass: "/turmas/nova",
  lessons: "/aulas",
  newLesson: "/aulas/nova",
  catalog: "/cadastros",
  importData: "/cadastros/importar",
  finance: "/financeiro",
  newCharge: "/financeiro/nova",
} as const;

export const studentPath = (id: string) => `/alunos/${id}`;
export const editStudentPath = (id: string) => `/alunos/${id}/editar`;
export const classPath = (id: string) => `/turmas/${id}`;
export const editClassPath = (id: string) => `/turmas/${id}/editar`;
export const lessonPath = (id: string) => `/aulas/${id}`;
export const editLessonPath = (id: string) => `/aulas/${id}/editar`;
export const chargePath = (id: string) => `/financeiro/${id}`;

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
