"use client";

import { useState } from "react";
import Image from "next/image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { useSchoolYearSwitch } from "./hooks/useSchoolYearSwitch";

export type SelectableSchool = {
  sc: string;
  name: string;
  logo?: string | null;
};

interface ActiveSchoolProps {
  activeSchool: { sc: string; name: string; logo?: string | null };
  /** Schools the user may switch to, resolved server-side from user.schools. */
  schools?: SelectableSchool[];
  userId?: string;
  /** Larger, labelled variant for the profile page */
  variant?: "header" | "card";
}

const ActiveSchool = ({ activeSchool, schools, userId, variant = "header" }: ActiveSchoolProps) => {
  const [open, setOpen] = useState(false);
  const { isPending, switchSchool } = useSchoolYearSwitch(userId);

  const selectableSchools = schools ?? [];
  const hasMultipleSchools = selectableSchools.length > 1;
  const header = variant === "header";

  const handleSchoolChange = (schoolSc: string) => {
    setOpen(false);
    switchSchool(schoolSc);
  };

  const logo = (
    <Image
      src={activeSchool.logo ?? "/logos/slusd-logo.png"}
      width={header ? 44 : 40}
      height={header ? 44 : 40}
      alt=""
      className="shrink-0 rounded-md"
    />
  );

  // In the header the school is the page's title: its logo, the site name in small
  // print above, and the school's name in the largest type on the bar.
  const name = header ? (
    <span className="hidden min-w-0 text-left leading-tight sm:block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-title-foreground/75">SLUSD Data</span>
      <span className="block max-w-[16rem] truncate text-lg font-bold text-title-foreground lg:max-w-[26rem]">
        {activeSchool.name}
      </span>
    </span>
  ) : (
    <span className={`font-semibold ${hasMultipleSchools ? "max-w-[200px] flex-1 truncate text-left" : ""}`}>
      {activeSchool.name}
    </span>
  );

  // If user only has one school, show static display
  if (!hasMultipleSchools) {
    return (
      <div className={`flex min-w-0 items-center ${header ? "gap-3" : "gap-2"}`}>
        {logo}
        {name}
        {header && <span className="sr-only sm:hidden">{activeSchool.name}</span>}
      </div>
    );
  }

  // Multiple schools - show dropdown
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        className={
          header
            ? "-ml-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-title-foreground/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-trim"
            : "flex w-full items-center gap-3 rounded-lg border px-3 py-2 hover:bg-muted transition-colors focus:outline-hidden"
        }
        disabled={isPending}
        aria-label={`Active school: ${activeSchool.name}. Change school`}
      >
        {isPending ? (
          <Loader2 className={`animate-spin ${header ? "h-11 w-11 p-1.5 text-title-foreground/70" : "h-8 w-8 text-muted-foreground"}`} />
        ) : (
          logo
        )}
        {name}
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${header ? "text-title-foreground/75" : "text-muted-foreground"} ${
            open ? "rotate-180" : ""
          }`}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={header ? "start" : "center"} className="w-72 max-h-[70vh] overflow-y-auto">
        {selectableSchools.map((school) => (
          <DropdownMenuItem
            key={school.sc}
            onClick={() => handleSchoolChange(school.sc)}
            className="gap-3 py-2.5"
          >
            <Image
              src={school.logo || "/logos/slusd-logo.png"}
              width={28}
              height={28}
              alt={school.name}
              className="rounded-xs"
            />
            <span className="flex-1 truncate">{school.name}</span>
            {school.sc === activeSchool.sc && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ActiveSchool;
