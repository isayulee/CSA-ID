import { runPortalMutation } from "@/lib/portal/access";
import { moveBoard } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, moveBoard, { maxBytes: 4096 });
}
