import { createFileRoute } from "@tanstack/react-router";
import { AppHeader } from "@/components/app-header";
import { CommandCenter } from "@/components/command-center/command-center";

// The shared root RequireAuth guard owns session loading and login redirects.
// Data loads from the authenticated UI under database row-level rules, never from a public loader.
export const Route = createFileRoute("/command-center")({
  head: () => ({
    meta: [
      { title: "Revenue Command Center — MyUSA AI 1st OS" },
      {
        name: "description",
        content:
          "Private operating view for projects, priorities, revenue, roadblocks and daily execution.",
      },
      { property: "og:title", content: "Revenue Command Center — MyUSA AI 1st OS" },
      {
        property: "og:description",
        content:
          "Private operating view for projects, priorities, revenue, roadblocks and daily execution.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CommandCenterPage,
});

function CommandCenterPage() {
  return (
    <>
      <AppHeader title="Command Center" subtitle="MyUSA AI 1st OS | Revenue" readOnly />
      <CommandCenter />
    </>
  );
}
