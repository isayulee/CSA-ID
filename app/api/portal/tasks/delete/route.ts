import { runPortalMutation } from "@/lib/portal/access";
import { deleteTask } from "@/lib/portal/task-writes";

export async function POST(request: Request) {
  return runPortalMutation(request, deleteTask);
}
