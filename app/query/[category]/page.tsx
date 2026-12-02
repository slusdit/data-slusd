import { notFound, redirect } from "next/navigation";
import { auth, SessionUser } from "@/auth";
import { getReportCatalogueFor } from "@/lib/reportCatalogue";
import PageHeader from "@/app/components/PageHeader";
import CategoryReportList from "@/app/components/CategoryReportList";
import { Card, CardContent } from "@/components/ui/card";

interface PageProps {
  params: Promise<{ category: string }>;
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
      <PageHeader title={label} description={`${reports.length} report${reports.length === 1 ? "" : "s"}`} />

      {reports.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            No reports in this category are available to you.
          </CardContent>
        </Card>
      ) : (
        <CategoryReportList reports={reports} />
      )}
    </div>
  );
}
