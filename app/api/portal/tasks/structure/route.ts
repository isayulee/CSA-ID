import { runPortalMutation } from "@/lib/portal/access";
import { writeBoard } from "@/lib/portal/board-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, writeBoard);
}
