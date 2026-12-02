import { runPortalRead } from "@/lib/portal/access";
import { readMyTasks } from "@/lib/portal/tasks";

export async function GET(request: Request) {
  return runPortalRead(request, readMyTasks);
}
