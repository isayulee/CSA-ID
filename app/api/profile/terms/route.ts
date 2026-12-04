import { getCurrentAccount } from "@/lib/auth/current-user";
import { getDb } from "@/lib/db";
import { runMutation } from "@/lib/http/action-runner";
import { acceptTerms } from "@/lib/profile-lifecycle";

export async function POST(request: Request) {
  return runMutation(request, getCurrentAccount, async ({ user }, body) => {
    const accepted = await acceptTerms(getDb(), user.id, (body as { version?: unknown } | null)?.version);
    if (!accepted) return { status: 409, body: { error: "The Terms of Use have changed. Reload the page to read the current version." } };
    return { body: { ok: true } };
  }, { maxBytes: 256 });
}
