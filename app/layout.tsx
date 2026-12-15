import type { Metadata } from "next";
import { Inter as FontSans } from "next/font/google";
import "./globals.css";
import UnauthorizedButton from '@/app/components/UnauthorizedButton'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from '@/app/components/providers/ThemeProvider'
import MainHeader from "./components/MainHeader";
import SessionProvider from "@/app/components/providers/SessionProvider";
import { auth, SessionUser } from "@/auth";
import {
  TooltipProvider,
} from "@/components/ui/tooltip"
import EmulationBanner from "./components/EmulationBanner";
import StudentPanelHost from "./components/StudentPanel";
import { StartPageMarker } from "./components/home/StartPage";
import { schoolThemeCss } from "@/lib/schoolThemes";

const fontSans = FontSans({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  // pages set their own name; the tab reads "Admin | SLUSD Data"
  title: { default: "SLUSD Data", template: "%s | SLUSD Data" },
  description: "SLUSD Data",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth()
  const user = session?.user as SessionUser | undefined;
  const isEmulating = user?.isEmulating && user?.emulatingUser && user?.realUser;
  // the active school's colours, over the district theme in globals.css
  const schoolCss = schoolThemeCss(user?.activeSchool);

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${fontSans.className} w-full bg-background flex flex-col min-h-screen`} suppressHydrationWarning>
        {schoolCss && <style dangerouslySetInnerHTML={{ __html: schoolCss }} />}
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider
            delayDuration={1800}
          >
              {/* First stop for keyboard users: jump past the header */}
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-ring"
              >
                Skip to main content
              </a>
              {/* Emulation Banner - shows when admin is viewing as another user */}
              {isEmulating && user?.emulatingUser && user?.realUser && (
                <EmulationBanner
                  emulatingUser={user.emulatingUser}
                  realUser={user.realUser}
                />
              )}
              {/* the emulation banner is fixed over the top 32px; keep the header clear of it */}
              {isEmulating && <div aria-hidden="true" className="h-8 shrink-0" />}
              {/* Signed in, the header's top row (4.5rem: school, search, year, user) scrolls away
                  and only the tab row stays stuck to the top, so grids keep their height. */}
              <div
                className={`sticky z-40 ${
                  session
                    ? isEmulating
                      ? 'top-[calc(32px-4.5rem)]'
                      : 'top-[-4.5rem]'
                    : isEmulating
                      ? 'top-[32px]'
                      : 'top-0'
                }`}
              >
                <MainHeader session={session} />
              </div>
              <main id="main-content" tabIndex={-1} className={`outline-hidden flex-grow flex justify-center overflow-y-auto ${isEmulating ? 'pt-0' : ''}`}>
                {/* the page column; MainHeader lines its content up with it */}
                <div className="w-full px-3 sm:px-5 lg:px-8">
                  {session ? children :
                    <UnauthorizedButton
                      home
                    />
                  }
                </div>
              </main>
          </TooltipProvider>
              {/* opened by student links in report grids (StudentLink) */}
              {session && <StudentPanelHost />}
              {session && <StartPageMarker />}
          <Toaster richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}