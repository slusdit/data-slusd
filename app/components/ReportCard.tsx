// One report as a card that opens it: used on a category's page and on the Reports page.
import Link from "next/link";
import { BarChart3, Star, Table2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { reportHref, type SearchableReport } from "@/lib/reportSearch";

export type CardReport = SearchableReport & { chart?: boolean };

type Props = {
  report: CardReport;
  /** name the report's category on the card (when cards from several categories are mixed) */
  showCategory?: boolean;
  favorite?: boolean;
};

export default function ReportCard({ report, showCategory = false, favorite = false }: Props) {
  const Icon = report.chart ? BarChart3 : Table2;
  return (
    <Link href={reportHref(report)} className="group block h-full">
      <Card className="h-full transition-colors group-hover:border-primary">
        <CardHeader>
          {showCategory && (
            <Badge variant="outline" className="mb-1 w-fit text-xs font-normal">
              {report.category?.label || "Uncategorized"}
            </Badge>
          )}
          <CardTitle className="flex items-start gap-2 text-base">
            <span title={report.chart ? "Chart and table" : "Table"} className="mt-0.5 shrink-0">
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">{report.chart ? "Chart and table: " : "Table: "}</span>
            </span>
            <span className="min-w-0 flex-1 group-hover:text-primary">{report.name}</span>
            {favorite && (
              <>
                <Star className="mt-0.5 h-4 w-4 shrink-0 fill-yellow-400 text-yellow-400" aria-hidden="true" />
                <span className="sr-only">(favorite)</span>
              </>
            )}
          </CardTitle>
          {report.description && <CardDescription className="line-clamp-3">{report.description}</CardDescription>}
        </CardHeader>
      </Card>
    </Link>
  );
}
