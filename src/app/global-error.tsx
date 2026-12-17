"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          background: "#f5f6f1",
          color: "#142235",
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          padding: "1.25rem",
          textAlign: "center",
        }}
      >
        <div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 800 }}>Algo deu errado</h1>
          <p style={{ color: "#5b6779" }}>Ocorreu um erro inesperado. Tente novamente.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1rem",
              height: "2.75rem",
              padding: "0 1.25rem",
              border: 0,
              borderRadius: "0.625rem",
              background: "#c7f36b",
              color: "#142235",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  );
}
