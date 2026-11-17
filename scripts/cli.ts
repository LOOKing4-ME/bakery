import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { db } from "@/lib/db";
import { runCli } from "./cli-core";

async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^(y|yes|т|тийм)$/i.test((await rl.question(question)).trim());
  } finally {
    rl.close();
  }
}

runCli(process.argv.slice(2), { print: (line) => console.log(line), confirm })
  .then((code) => {
    process.exitCode = code;
  })
  .finally(() => db.$disconnect());
