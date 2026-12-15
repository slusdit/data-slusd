import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth, SessionUser } from "@/auth";
import { getReportCatalogueFor } from "@/lib/reportCatalogue";
import PageHeader from "@/app/components/PageHeader";
import ReportsBrowser from "@/app/components/ReportsBrowser";

export const metadata: Metadata = { title: "Reports" };

/**
 * Every report the signed-in user may open, by category, with a search box. The
 * catalogue is the cached, role-filtered one the header search uses, so nothing the
 * user cannot open is sent to the browser.
 */
export default async function ReportsPage() {
  const session = await auth();
  if (!session?.user) redirect("/");
  const user = session.user as SessionUser;
  const catalogue = await getReportCatalogueFor(user);

  return (
    <div className="w-full py-6">
      <PageHeader title="Reports" description="Everything you can open, by category. Search by name, description or category." />
      <ReportsBrowser
        reports={catalogue.queries}
        categories={catalogue.categories.map((category) => ({ label: category.label, value: category.value }))}
        favoriteIds={(user.favorites ?? []).map((favorite) => favorite.id)}
      />
    </div>
  );
}
