// What a page or section shows when it has nothing to list: what is missing, why, and
// (when there is one) the next thing to do. Pages used to word and style this each
// in their own way.
import type { ReactNode } from "react";

type Props = {
  /** a lucide icon element, e.g. <Star /> */
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** buttons or links for the next step */
  children?: ReactNode;
  /** "section" sits inside a page (dashed outline); "page" stands alone */
  variant?: "section" | "page";
  className?: string;
};

export default function EmptyState({ icon, title, description, children, variant = "section", className = "" }: Props) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-border/70 bg-card px-6 text-center shadow-card ${
        variant === "page" ? "min-h-[300px] py-12" : "border-dashed py-10"
      } ${className}`}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:h-6 [&_svg]:w-6"
        >
          {icon}
        </div>
      )}
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
