import { runPortalMutation } from "@/lib/portal/access";
import { archiveBoard } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, archiveBoard, { maxBytes: 1024 });
}
