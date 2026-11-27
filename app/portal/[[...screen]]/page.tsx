import { notFound } from "next/navigation";
import { AdviserDeskPrototype } from "@/components/portal/adviser-desk-prototype";
import { PortalPreview } from "@/components/portal/portal-preview";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";

type PortalSearch = Promise<{ request?: string | string[]; variant?: string | string[] }>;

export async function generateMetadata({ searchParams }: { searchParams: PortalSearch }) {
  const { variant } = await searchParams;
  return {
    title: variant === "desk" || variant === "ledger" ? "Adviser Desk prototype" : "Peer Adviser Portal preview",
    robots: { index: false, follow: false },
  };
}

export default async function PortalPage({ params, searchParams }: { params: Promise<{ screen?: string[] }>; searchParams: PortalSearch }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { screen = [] } = await params;
  const [area, kitId, action] = screen;
  const { request, variant } = await searchParams;
  if (variant === "desk" || variant === "ledger") {
    const requestId = typeof request === "string" ? request : undefined;
    if (!area) return <AdviserDeskPrototype area="home" variant={variant} />;
    if (area === "kits" && screen.length <= 2) return <AdviserDeskPrototype area={area} kitId={kitId} variant={variant} />;
    if (screen.length === 1 && area === "profile") {
      const profileEditor = await readCurrentProfileEditor();
      return <AdviserDeskPrototype area={area} variant={variant} profileEditor={profileEditor} />;
    }
    if (screen.length === 1 && (area === "scheduler" || area === "directory" || area === "me")) {
      return <AdviserDeskPrototype area={area} requestId={requestId} variant={variant} />;
    }
    notFound();
  }
  if (!area) return <PortalPreview area="home" />;
  if (area === "kits" && screen.length <= 3 && (!action || action === "edit" && kitId !== "new")) {
    return <PortalPreview area="kits" kitId={kitId} edit={action === "edit" || kitId === "new"} />;
  }
  if (screen.length === 1 && (area === "scheduler" || area === "directory" || area === "me")) {
    return <PortalPreview area={area} requestId={typeof request === "string" ? request : undefined} />;
  }
  notFound();
}
