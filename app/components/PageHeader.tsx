// The heading every page starts with: where you are (breadcrumb), the page title, an
// optional one-line description, badges beside the title and actions on the right.
//
// Pages used to build this by hand, each a little differently (a "Go Back" button on
// some, a Home link on one, nothing on others, three heading sizes).
import { Fragment, type ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type Crumb = { label: string; href: string };

type Props = {
  title: string;
  description?: ReactNode;
  /** pages above this one, after Home; Home is always first */
  crumbs?: Crumb[];
  /** shown in the breadcrumb for this page when it should differ from the title */
  crumbLabel?: string;
  /** small labels beside the title, e.g. a "Preview" tag */
  badges?: ReactNode;
  /** buttons on the right */
  actions?: ReactNode;
  /** icon tile to the left of the title */
  icon?: ReactNode;
  className?: string;
};

export default function PageHeader({ title, description, crumbs = [], crumbLabel, badges, actions, icon, className = "" }: Props) {
  return (
    <div className={`mb-6 space-y-3 ${className}`}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Home</BreadcrumbLink>
          </BreadcrumbItem>
          {crumbs.map((crumb) => (
            <Fragment key={crumb.href}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href={crumb.href}>{crumb.label}</BreadcrumbLink>
              </BreadcrumbItem>
            </Fragment>
          ))}
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{crumbLabel ?? title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
              {badges}
            </div>
            {description && <div className="text-muted-foreground">{description}</div>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
