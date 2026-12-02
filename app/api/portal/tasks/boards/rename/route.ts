import { runPortalMutation } from "@/lib/portal/access";
import { renameBoard } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, renameBoard, { maxBytes: 1024 });
}
