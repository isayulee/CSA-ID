import { runPortalAdminAction } from "@/lib/portal/access";
import { renameProject } from "@/lib/portal/project-admin";

export async function POST(request: Request) {
  return runPortalAdminAction(request, renameProject);
}
