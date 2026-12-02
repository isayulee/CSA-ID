import { runPortalMutation } from "@/lib/portal/access";
import { deleteColumn } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, deleteColumn, { maxBytes: 1024 });
}
