import { runPortalMutation } from "@/lib/portal/access";
import { updateTask } from "@/lib/portal/task-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, updateTask);
}
