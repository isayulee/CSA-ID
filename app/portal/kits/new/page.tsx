import { notFound } from "next/navigation";
import { AdviserDesk } from "@/components/portal/adviser-desk";

export default function NewTeachingKitPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <AdviserDesk area="kits" kitId="new" editKit />;
}
