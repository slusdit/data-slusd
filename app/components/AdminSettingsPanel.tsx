"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, Settings, Calendar, Check, Mail, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { setDocReviewRecipients, sendDocReviewTest } from "@/lib/actions/docReview";
import { toast } from "sonner";

// Import from shared module
import { AVAILABLE_DB_YEARS } from '@/lib/schoolYear';

interface AdminSettingsPanelProps {
  currentDefaultYear: number;
  calculatedYear: number;
  userId: string;
  onUpdateDefaultYear: (year: number, userId: string) => Promise<void>;
  docReview: { recipients: string[]; mailReady: boolean; from: string };
}

export default function AdminSettingsPanel({
  currentDefaultYear,
  calculatedYear,
  userId,
  onUpdateDefaultYear,
  docReview,
}: AdminSettingsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedYear, setSelectedYear] = useState<number>(currentDefaultYear);

  const handleSave = () => {
    startTransition(async () => {
      try {
        await onUpdateDefaultYear(selectedYear, userId);
        toast.success("Default year updated successfully");
        router.refresh();
      } catch (error) {
        console.error("Error updating default year:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        toast.error(`Failed to update default year: ${errorMessage}. Please try again or contact support if the issue persists.`);
      }
    });
  };

  const savedReview = docReview.recipients.join(", ");
  const [reviewInput, setReviewInput] = useState(savedReview);
  const [reviewPending, startReview] = useTransition();
  const reviewChanged = reviewInput.trim() !== savedReview;

  const saveReview = () => {
    startReview(async () => {
      const result = await setDocReviewRecipients(reviewInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setReviewInput(result.addresses.join(", "));
      toast.success(result.addresses.length > 0 ? "Review addresses saved" : "Unrecognised files will not be emailed");
      router.refresh();
    });
  };

  const testReview = () => {
    startReview(async () => {
      const result = await sendDocReviewTest();
      if (result.ok) toast.success(`Test message sent to ${result.sentTo.join(", ")}`);
      else toast.error(result.error);
    });
  };

  const hasChanges = selectedYear !== currentDefaultYear;
  const isUsingCalculated = currentDefaultYear === calculatedYear;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings className="h-5 w-5" />
          System Settings
        </CardTitle>
        <CardDescription>
          Configure application-wide settings
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Default Database Year Setting */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <Label htmlFor="defaultYear" className="text-base font-medium">
              Default Database Year
            </Label>
          </div>
          <p className="text-sm text-muted-foreground">
            The default school year database that new users and users without a preference will query.
            The system calculates the current school year as <strong>{AVAILABLE_DB_YEARS.find(y => y.year === calculatedYear)?.label}</strong> based on today&apos;s date.
          </p>
          <div className="flex items-center gap-4">
            <Select
              value={selectedYear.toString()}
              onValueChange={(value) => setSelectedYear(parseInt(value, 10))}
              disabled={isPending}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AVAILABLE_DB_YEARS.map((yearInfo) => (
                  <SelectItem key={yearInfo.year} value={yearInfo.year.toString()}>
                    <span className="flex items-center gap-2">
                      {yearInfo.label}
                      {yearInfo.year === calculatedYear && (
                        <span className="text-xs text-muted-foreground">(calculated)</span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              onClick={handleSave}
              disabled={isPending || !hasChanges}
              size="sm"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  Save
                </>
              )}
            </Button>
          </div>
          {!isUsingCalculated && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Override active: Using {AVAILABLE_DB_YEARS.find(y => y.year === currentDefaultYear)?.label} instead of calculated {AVAILABLE_DB_YEARS.find(y => y.year === calculatedYear)?.label}
            </p>
          )}
        </div>

        {/* Unrecognised documents */}
        <div className="space-y-3 border-t pt-6">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-muted-foreground" />
            <Label htmlFor="docReview" className="text-base font-medium">
              Unrecognised documents
            </Label>
          </div>
          <p className="text-sm text-muted-foreground">
            When a file dropped on Document Upload is not recognised as any known form, nothing in it is filed and the
            PDF is emailed to these addresses. The file can hold student records, so only @slusd.us addresses are
            accepted. Leave it empty to send nothing.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              id="docReview"
              type="text"
              inputMode="email"
              autoComplete="off"
              className="w-full max-w-md"
              placeholder="name@slusd.us, another@slusd.us"
              value={reviewInput}
              onChange={(event) => setReviewInput(event.target.value)}
              disabled={reviewPending}
            />
            <Button onClick={saveReview} disabled={reviewPending || !reviewChanged} size="sm">
              {reviewPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Save
            </Button>
            <Button
              onClick={testReview}
              disabled={reviewPending || reviewChanged || docReview.recipients.length === 0 || !docReview.mailReady}
              size="sm"
              variant="outline"
            >
              <Send className="mr-2 h-4 w-4" />
              Send test message
            </Button>
          </div>
          {docReview.mailReady ? (
            <p className="text-xs text-muted-foreground">Mail is sent from {docReview.from}.</p>
          ) : (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              This server cannot send mail yet: the SMTP settings are missing from its .env file. Nothing is emailed
              until they are added and the app is restarted.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
