"use client";

/** Search box for an AG Grid quick filter: bind `value` to the grid's `quickFilterText`. */
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

interface GridSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export default function GridSearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}: GridSearchInputProps) {
  return (
    <div className={`relative w-64 ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 pl-8 pr-8"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
