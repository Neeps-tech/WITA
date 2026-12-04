import SiteLayout from "@/components/wita/SiteLayout";
import Events from "@/views/Events";

export const dynamic = "force-dynamic";

export default function EventsPage() {
  return (
    <SiteLayout>
      <Events />
    </SiteLayout>
  );
}
