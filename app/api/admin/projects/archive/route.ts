import { runPortalAdminAction } from "@/lib/portal/access";
import { archiveProject } from "@/lib/portal/project-admin";

export async function POST(request: Request) {
  return runPortalAdminAction(request, archiveProject);
}
