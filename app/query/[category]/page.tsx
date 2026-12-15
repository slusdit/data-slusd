import { notFound, redirect } from "next/navigation";
import { auth, SessionUser } from "@/auth";
import { getReportCatalogueFor } from "@/lib/reportCatalogue";
import PageHeader from "@/app/components/PageHeader";
import CategoryReportList from "@/app/components/CategoryReportList";
import EmptyState from "@/app/components/EmptyState";
import { Button } from "@/components/ui/button";
import { FolderOpen } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";

interface PageProps {
  params: Promise<{ category: string }>;
}

// Browser tab title: the category's label, if this user can see the category
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params;
  const session = await auth();
  if (!session?.user) return {};
  const { categories } = await getReportCatalogueFor(session.user as SessionUser);
  const found = categories.find((c) => c.value === decodeURIComponent(category));
  return found ? { title: found.label } : {};
}

/**
 * Lists the reports in one category (finding U6): the report page's breadcrumb
 * has always linked here. Only reports the viewer may open are listed.
 */
export default async function CategoryPage({ params }: PageProps) {
  const { category } = await params;
  const value = decodeURIComponent(category);

  const session = await auth();
  if (!session?.user) {
    redirect("/");
  }
  const user = session.user as SessionUser;

  const catalogue = await getReportCatalogueFor(user);
  const categoryInfo = catalogue.categories.find((c) => c.value === value);
  const reports = catalogue.queries.filter((q) => (q.category?.value ?? "uncategorized") === value);

  if (!categoryInfo && reports.length === 0) {
    notFound();
  }

  const label = categoryInfo?.label ?? "Uncategorized";

  return (
    <div className="container mx-auto px-4 py-6 space-y-4">
      <PageHeader title={label} crumbs={[{ label: "Reports", href: "/reports" }]} description={`${reports.length} report${reports.length === 1 ? "" : "s"}`} />

      {reports.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="No reports here for you"
          description="This category has no reports your account can open. If you expected to see one, ask a site administrator to check your roles."
        >
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
        </EmptyState>
      ) : (
        <CategoryReportList reports={reports} />
      )}
    </div>
  );
}
