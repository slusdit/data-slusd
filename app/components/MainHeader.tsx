import Link from "next/link";
import Image from "next/image";
import UserMenu from "./UserMenu";
import { Button } from "@/components/ui/button";
import { auth, SessionUser } from "@/auth";
import { QueryCategory } from "@prisma/client";
import type { Session } from "next-auth";
import { QueryWithCategory } from "./QueryBar";
import prisma from "@/lib/db";
import { getReportCatalogueFor } from "@/lib/reportCatalogue";
import ActiveSchool, { SelectableSchool } from "./ActiveSchool";
import YearSelector from "./YearSelector";
import CommandPalette from "./CommandPalette";
import { navPagesFor, type NavPage } from "@/lib/navPages";
import MainNavTabs from "./MainNavTabs";

export default async function MainHeader({
  session,
}: {
  session: Session | null;
}) {
  let schoolInfo;
  let categories: (QueryCategory & { roles: { role: string }[] })[] = [];
  let queries: QueryWithCategory[] = [];
  let selectableSchools: SelectableSchool[] = [];
  let pages: NavPage[] = [];

  if (session?.user) {
    const user = session.user as unknown as SessionUser;
    // Only the schools assigned to this user account: the UserSchool rows and
    // addedSchools/blockedSchools overrides managed in the admin dashboard.
    // No implicit widening — an admin or a district-wide (sc 0) Aeries
    // permission does not by itself put every school in the picker.
    const allowedSchoolCodes = user.schools ?? [];

    // School info, the cached role-filtered report catalogue (finding P4), and
    // the picker's schools, in parallel
    const [schoolResult, catalogue, selectableResult] = await Promise.all([
      prisma.schoolInfo.findUnique({
        where: {
          sc: session?.user?.activeSchool.toString(),
        },
      }),
      getReportCatalogueFor(user),
      prisma.schoolInfo.findMany({
        where: { sc: { in: allowedSchoolCodes } },
        select: { sc: true, name: true, logo: true },
        orderBy: { name: "asc" },
      }),
    ]);

    schoolInfo = schoolResult;
    categories = catalogue.categories;
    queries = catalogue.queries as unknown as QueryWithCategory[];
    selectableSchools = selectableResult;
    pages = navPagesFor(user);
  }

  // The header: a solid bar in the school colour (--title) holding the logo, search,
  // active school, year and user menu, then the page tabs, all sitting on a line of
  // the trim colour. Its content lines up with the page column in app/layout.tsx.
  const sessionUser = session?.user ? (session.user as unknown as SessionUser) : null;
  return (
    <header className="w-full border-b-4 border-trim bg-title text-title-foreground shadow-md print:hidden">
      <div className="mx-auto w-[95%] lg:w-[90%]">
        <div className="flex h-14 items-center justify-between gap-2 text-xl font-bold">
          {/* Left section: Logo */}
          <div className="flex min-w-0 items-center">
            <Button
              asChild
              variant="link"
              className="px-0 text-xl font-bold text-title-foreground"
            >
              <Link href="/">
                <Image
                  src="/logos/slusd-logo.png"
                  alt=""
                  width={36}
                  height={36}
                  className="mr-1"
                />
                <span className="max-sm:sr-only">SLUSD Data</span>
              </Link>
            </Button>

            {/* Report search: the one way to reach a report from the header (search, favourites, categories) */}
            {sessionUser && (
              <div className="ml-4">
                <CommandPalette
                  reports={queries.map((q) => ({
                    id: q.id,
                    name: q.name,
                    description: q.description,
                    category: q.category ? { label: q.category.label, value: q.category.value } : null,
                  }))}
                  categories={categories.map((c) => ({ label: c.label, value: c.value }))}
                  pages={pages}
                  favoriteIds={(sessionUser.favorites || []).map((f) => f.id)}
                />
              </div>
            )}
          </div>

          {/* Center section: Active School (clickable if user has multiple schools) */}
          {schoolInfo && (
            <ActiveSchool
              activeSchool={schoolInfo}
              schools={selectableSchools}
              userId={sessionUser?.id}
            />
          )}

          {/* Right section: year selector and user menu */}
          <div className="flex items-center gap-2">
            {sessionUser && (
              <YearSelector
                activeDbYear={sessionUser.activeDbYear ?? 26}
                userId={sessionUser.id}
              />
            )}
            <UserMenu
              user={
                sessionUser
                  ? {
                      id: sessionUser.id,
                      name: sessionUser.name,
                      email: sessionUser.email,
                      image: sessionUser.image,
                      admin: sessionUser.admin,
                      roles: sessionUser.roles,
                    }
                  : null
              }
            />
          </div>
        </div>

        {/* The pages this user may open, as tabs */}
        {sessionUser && <MainNavTabs pages={pages} />}
      </div>
    </header>
  );
}
