import { runPortalMutation } from "@/lib/portal/access";
import { addColumn } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, addColumn, { maxBytes: 1024 });
}
