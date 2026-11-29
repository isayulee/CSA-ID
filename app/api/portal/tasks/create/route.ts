import { runPortalMutation } from "@/lib/portal/access";
import { createTask } from "@/lib/portal/task-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, createTask);
}
