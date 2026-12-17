import { loadTestEnv, migrateTestDatabase } from "../support/test-database";

export default function setup() {
  migrateTestDatabase(loadTestEnv());
}
