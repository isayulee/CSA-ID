import "server-only";
import { NextResponse } from "next/server";
import { isAdministrator, type AdminDeps, type AdminResult, type Actor } from "@/lib/admin";
import { getCurrentAdministrator } from "@/lib/auth/current-administrator";
import { getCurrentAccount } from "@/lib/auth/current-user";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { getBindings } from "@/lib/cloudflare";
import { getDb } from "@/lib/db";
import { purgeProfilePage } from "@/lib/edge-cache";
import { guardMutation, type GuardOptions } from "./mutation-guard";

type MutationResult = {
  status?: number;
  body: object;
  /** The Slug whose cached public page this action changed. */
  changedSlug?: string | null;
  endSession?: boolean;
};

/**
 * Runs one User or Administrator mutation: `guardMutation` first, then the
 * action, then the cached public page of `changedSlug` is cleared. The write
 * has already committed by then, so a failed clear never fails the request;
 * the cached page expires within a minute anyway (`PROFILE_CACHE_CONTROL`).
 */
export async function runMutation<A>(
  request: Request,
  getAccount: () => Promise<A | null>,
  action: (account: A, body: unknown) => Promise<MutationResult>,
  options: GuardOptions<A> = {},
) {
  const guard = await guardMutation(request, getAccount, options);
  if (!guard.ok) return guard.response;
  const result = await action(guard.account, guard.body);
  if (result.changedSlug) await purgeProfilePage(result.changedSlug, request.url).catch(() => {});
  const response = NextResponse.json(result.body, { status: result.status ?? 200, headers: { "cache-control": "no-store" } });
  if (result.endSession) response.cookies.delete(SESSION_COOKIE);
  return response;
}

type AdminAction = (deps: AdminDeps, actor: Actor, raw: unknown) => Promise<AdminResult>;

async function performAdminAction(action: AdminAction, user: Actor, raw: unknown) {
  const { KV, ADMIN_GOOGLE_SUBS } = getBindings();
  const result = await action({ db: getDb(), kv: KV, adminSubs: ADMIN_GOOGLE_SUBS }, user, raw);
  return { ...result, changedSlug: "ok" in result.body ? result.body.slug : null };
}

/**
 * A User who is not on the allowlist fails the guard's account check, so they
 * get the same 401 as a signed-out visitor and their body is never parsed.
 */
export function runAdminAction(request: Request, action: AdminAction) {
  return runMutation(request, getCurrentAdministrator, (account, raw) => performAdminAction(action, account.user, raw), { maxBytes: 4096 });
}

/** Like `runAdminAction`, but a signed-in User who is not on the allowlist gets a 403, still before their body is parsed. */
export function runForbiddingAdminAction(request: Request, action: AdminAction) {
  return runMutation(request, getCurrentAccount, (account, raw) => performAdminAction(action, account.user, raw), {
    maxBytes: 4096,
    authorize: (account) => isAdministrator(account.user, getBindings().ADMIN_GOOGLE_SUBS),
  });
}
