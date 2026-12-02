import { runPortalMutation } from "@/lib/portal/access";
import { markDoneColumn } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, markDoneColumn, { maxBytes: 1024 });
}
