import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare } from "miniflare";
import * as schema from "@/lib/db/schema";
import { TERMS_VERSION } from "@/lib/legal";

/** Runs one migration file, statement by statement, the way wrangler applies it. */
export async function applyMigration(d1: D1Database, file: string) {
  const statements = readFileSync(join(process.cwd(), "migrations", file), "utf8").split("--> statement-breakpoint");
  for (const statement of statements) await d1.prepare(statement).run();
}

/** A fresh in-memory D1 with every migration applied, or only those that sort before `before`. */
export async function createTestDb({ before }: { before?: string } = {}) {
  const mf = new Miniflare({
    workers: [
      {
        modules: true,
        script: "export default { fetch() { return new Response('ok') } }",
        d1Databases: { DB: "test-db" },
      },
    ],
  });
  const d1 = await mf.getD1Database("DB");
  const files = readdirSync(join(process.cwd(), "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files.filter((f) => before === undefined || f < before)) await applyMigration(d1, file);
  return { db: drizzle(d1, { schema }), d1, dispose: () => mf.dispose() };
}

export async function multipartRequest(url: string, bytes: Uint8Array, type = "image/jpeg") {
  const form = new FormData();
  form.set("file", new File([bytes as BlobPart], "upload", { type }));
  const encoded = new Request(url, { method: "POST", body: form });
  const body = await encoded.arrayBuffer();
  return new Request(url, { method: "POST", body, headers: { origin: new URL(url).origin, "content-type": encoded.headers.get("content-type")!, "content-length": String(body.byteLength) } });
}

/** Profile columns for a User who has accepted the current Terms, which publish requires. */
export const acceptedTerms = { termsVersion: TERMS_VERSION, termsAcceptedAt: 1_700_000_000 };
