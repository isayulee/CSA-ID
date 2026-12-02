import { runPortalMutation } from "@/lib/portal/access";
import { renameColumn } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, renameColumn, { maxBytes: 1024 });
}
