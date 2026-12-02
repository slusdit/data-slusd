import { auth, SessionUser } from "@/auth";
import { QueryWithCategory } from "./components/QueryBar";
import prisma from "@/lib/db";
import { getReportCatalogueFor } from "@/lib/reportCatalogue";
import Dashboard from "./components/Dashboard";
import ReportsSidebar from "./components/ReportsSidebar";
import { snapshotCards } from "./components/home/HomeSnapshot";
import { StartPageRedirect } from "./components/home/StartPage";
import { resolveStartPage, snapshotMetricsFor } from "@/lib/homePrefs";
import { navPagesFor } from "@/lib/navPages";
import { AVAILABLE_DB_YEARS } from "@/lib/schoolYear";
import { getUserSettings } from "@/lib/userPreferences";

export default async function Home() {
  const session = await auth();

  // If not logged in, show a simple landing page
  if (!session?.user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80vh] p-8">
        <h1 className="text-4xl font-bold mb-4">SLUSD Data Dashboard</h1>
        <p className="text-muted-foreground text-lg mb-8 text-center max-w-md">
          Access student data, reports, and analytics for San Leandro Unified School District.
        </p>
        <p className="text-muted-foreground">
          Please sign in with your @slusd.us account to continue.
        </p>
      </div>
    );
  }
  const user = session.user as SessionUser;

  // Cached, role-filtered catalogue (findings P4/S5): only reports this user may open are
  // serialized to the browser. The user's own home settings and the active school's name
  // load alongside it.
  const [catalogue, school, settings] = await Promise.all([
    getReportCatalogueFor(user),
    prisma.schoolInfo.findUnique({ where: { sc: String(user.activeSchool) }, select: { name: true } }),
    getUserSettings(user),
  ]);
  const queries = catalogue.queries as unknown as QueryWithCategory[];
  const pages = navPagesFor(user);

  // Snapshot cards: only the ones this user turned on AND may see are queried. Each
  // streams in on its own, so the page does not wait for Aeries.
  const allowedMetrics = snapshotMetricsFor(user);
  const snapshotVisible = settings.home.sections.find((section) => section.id === "snapshot")?.visible !== false;
  const shownMetrics = snapshotVisible
    ? settings.home.metrics.filter((metric) => metric.visible && allowedMetrics.includes(metric.id)).map((metric) => metric.id)
    : [];

  const start = resolveStartPage({ user: settings.startPage, role: settings.roleStartPage }, pages);
  const roleStart = resolveStartPage({ role: settings.roleStartPage }, pages);

  return (
    <>
      <StartPageRedirect href={start?.href ?? null} />

      {/* Slide-out Reports Sidebar */}
      <ReportsSidebar
        categories={catalogue.categories}
        queries={queries}
        user={session.user as any}
        session={session}
      />

      {/* Main Dashboard (the root layout provides the <main> landmark) */}
      <div className="min-h-[calc(100vh-4rem)]">
        <Dashboard
          user={user}
          activeSchool={user.activeSchool}
          reports={catalogue.queries}
          categories={catalogue.categories.map((category) => ({ label: category.label, value: category.value }))}
          pages={pages}
          schoolName={school?.name ?? null}
          yearLabel={AVAILABLE_DB_YEARS.find((year) => year.year === user.activeDbYear)?.label ?? null}
          home={settings.home}
          favoriteOrder={settings.favoriteOrder}
          startPage={settings.startPage}
          roleStartTitle={roleStart ? pages.find((page) => page.key === roleStart.key)?.title ?? null : null}
          allowedMetrics={allowedMetrics}
          snapshotCards={snapshotCards(user, shownMetrics)}
        />
      </div>
    </>
  );
}
