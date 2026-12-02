"use client";

// Downloads a standalone AG Chart as an image, for reports and slide decks.
//
// Uses the chart's own download(): it redraws the chart off screen at the requested
// size, so the slide-size image is sharp instead of a stretched copy of what is on
// the page, and on-page controls (zoom buttons, tooltips) are not in the picture.
import { useState, type RefObject } from "react";
import type { AgChartInstance } from "ag-charts-community";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** 16:9 at full HD: fills a PowerPoint or Google Slides slide without scaling up. */
export const SLIDE_IMAGE_SIZE = { width: 1920, height: 1080 } as const;

type ImageChoice = {
  key: string;
  label: string;
  fileFormat: "image/png" | "image/jpeg";
  extension: "png" | "jpg";
  size?: { width: number; height: number };
};

export const CHART_IMAGE_CHOICES: ImageChoice[] = [
  { key: "png", label: "PNG, as shown", fileFormat: "image/png", extension: "png" },
  {
    key: "png-slide",
    label: `PNG for slides (${SLIDE_IMAGE_SIZE.width} × ${SLIDE_IMAGE_SIZE.height})`,
    fileFormat: "image/png",
    extension: "png",
    size: SLIDE_IMAGE_SIZE,
  },
  { key: "jpg", label: "JPEG, as shown", fileFormat: "image/jpeg", extension: "jpg" },
];

/** A file name Windows and macOS both accept: no path or reserved characters. */
export function chartImageFileName(name: string, extension: string): string {
  const base = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120);
  return `${base || "chart"}.${extension}`;
}

type ExportChartButtonProps = {
  chartRef: RefObject<AgChartInstance | null>;
  /** File name without the extension. */
  filename?: string;
  disabled?: boolean;
  label?: string;
  variant?: ButtonProps["variant"];
};

const ExportChartButton = ({
  chartRef,
  filename = "chart",
  disabled = false,
  label = "Export Chart",
  variant,
}: ExportChartButtonProps) => {
  const [isExporting, setIsExporting] = useState(false);

  const exportChart = async (choice: ImageChoice) => {
    const chart = chartRef.current;
    if (!chart) {
      toast.error("The chart is not ready yet");
      return;
    }
    setIsExporting(true);
    try {
      await chart.download({
        fileName: chartImageFileName(filename, choice.extension),
        fileFormat: choice.fileFormat,
        ...choice.size,
      });
    } catch (error) {
      console.error("Error exporting chart:", error);
      toast.error("Could not export the chart");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant={variant} className="flex items-center gap-2" disabled={disabled || isExporting}>
          {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {isExporting ? "Exporting..." : label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {CHART_IMAGE_CHOICES.map((choice) => (
          <DropdownMenuItem key={choice.key} onClick={() => exportChart(choice)} disabled={isExporting}>
            {choice.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ExportChartButton;
