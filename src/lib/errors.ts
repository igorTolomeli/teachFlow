/**
 * Domain errors raised by use cases. Adapters (route handlers, server actions)
 * translate them into HTTP responses or form states.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  constructor(
    message: string,
    readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super("VALIDATION_ERROR", message);
  }
}

export class UnauthenticatedError extends DomainError {
  constructor(message = "Autenticação necessária.") {
    super("UNAUTHENTICATED", message);
  }
}

/** Used both for missing records and records outside the caller's organization. */
export class NotFoundError extends DomainError {
  constructor(message = "Recurso não encontrado.") {
    super("NOT_FOUND", message);
  }
}

export class ConflictError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}
