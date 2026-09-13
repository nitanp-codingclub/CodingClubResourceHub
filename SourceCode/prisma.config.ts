import { defineConfig } from '@prisma/config';
import dotenv from "dotenv";

dotenv.config();

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is missing in .env");
}

export default defineConfig({
  engine: "classic",
  datasource: {
    url: process.env.DATABASE_URL,
  },
});