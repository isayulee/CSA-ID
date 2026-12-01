import { runPortalRead } from "@/lib/portal/access";
import { listCourses } from "@/lib/portal/courses";

export async function GET(request: Request) {
  return runPortalRead(request, (db) => listCourses(db));
}
