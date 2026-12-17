// Creates `.env` from `.env.example`, filling local secrets with random values.
// Never overwrites an existing `.env`.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const target = ".env";

if (existsSync(target)) {
  console.error(`${target} já existe; nada foi alterado.`);
  process.exit(1);
}

const secret = (bytes) => randomBytes(bytes).toString("base64url");

const contents = readFileSync(".env.example", "utf8")
  .replace('BETTER_AUTH_SECRET=""', `BETTER_AUTH_SECRET="${secret(32)}"`)
  .replace('SEED_DEMO_PASSWORD=""', `SEED_DEMO_PASSWORD="${secret(12)}"`);

writeFileSync(target, contents, { flag: "wx" });
console.log(`${target} criado a partir de .env.example.`);
