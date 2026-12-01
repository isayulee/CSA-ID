import { liftSuspension } from "@/lib/admin";
import { runForbiddingAdminAction } from "@/lib/http/action-runner";

export async function POST(request: Request) {
  return runForbiddingAdminAction(request, liftSuspension);
}
