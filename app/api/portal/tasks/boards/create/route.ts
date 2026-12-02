import { runPortalMutation } from "@/lib/portal/access";
import { createBoard } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, createBoard, { maxBytes: 1024 });
}
