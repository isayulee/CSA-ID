import { runPortalMutation } from "@/lib/portal/access";
import { moveColumn } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, moveColumn, { maxBytes: 4096 });
}
