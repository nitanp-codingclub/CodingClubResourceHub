import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { assertSafeTestDatabase } from "./helpers/db";

const envTestPath = path.resolve(process.cwd(), ".env.test");
if (fs.existsSync(envTestPath)) {
  dotenv.config({ path: envTestPath, override: true, quiet: true });
}

assertSafeTestDatabase();
