import { runPortalMutation } from "@/lib/portal/access";
import { saveMyCourseCategories } from "@/lib/portal/me";

export async function POST(request: Request) {
  return runPortalMutation(request, saveMyCourseCategories, { maxBytes: 512 });
}
