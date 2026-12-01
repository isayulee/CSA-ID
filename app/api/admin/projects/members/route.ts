import { runPortalAdminAction } from "@/lib/portal/access";
import { updateProjectMembers } from "@/lib/portal/project-admin";

// Member IDs need more room than the other Administrator actions.
export async function POST(request: Request) {
  return runPortalAdminAction(request, updateProjectMembers, { maxBytes: 16 * 1024 });
}
