"use client";

import { createListCollection } from "@ark-ui/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, isApiError } from "@/lib/api-client";
import {
  type ClassSection,
  listClassSections,
} from "@/server/actions/academic";

interface ClassSectionSelectProps {
  programId?: string;
  termId?: string;
  value?: string;
  /** Cached section object (e.g. from localStorage) so the label stays synced while sections load. */
  selectedSection?: ClassSection | null;
  onValueChange?: (value: string) => void;
  /** Fires with the full section row on pick — used to back-fill context atoms. */
  onSectionChange?: (section: ClassSection) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  /** When true, fetches all active class sections when both programId and termId are omitted. Default is false. */
  loadAll?: boolean;
}

export function ClassSectionSelect({
  programId,
  termId,
  value,
  selectedSection,
  onValueChange,
  onSectionChange,
  disabled,
  className,
  placeholder = "Select class section",
  loadAll = false,
}: ClassSectionSelectProps) {
  const [sections, setSections] = useState<ClassSection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSections = useCallback(async () => {
    // If not loadAll and no filters provided, do not fetch
    if (!loadAll && !programId && !termId) {
      setSections([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Try server action
      const result = await listClassSections(programId, termId);
      if (result.ok) {
        // If caller passed filters (or server action returned non-empty for loadAll), use result
        if (result.data && (result.data.length > 0 || !loadAll)) {
          setSections(result.data);
          return;
        }
      }

      // 2. Direct browser API client fallback ONLY when loadAll is true
      // (ensures filtered queries never fall back to showing all sections)
      if (loadAll) {
        const directData = await api.get<ClassSection[]>(
          "/academic/class-sections",
        );
        setSections(directData ?? []);
      } else {
        setSections([]);
      }
    } catch (err) {
      // If direct fetch also failed, surface readable error
      const msg = isApiError(err)
        ? err.payload?.error || err.payload?.message || err.message
        : err instanceof Error
          ? err.message
          : "Couldn't load sections";
      setError(msg);
      setSections([]);
    } finally {
      setLoading(false);
    }
  }, [loadAll, programId, termId]);

  useEffect(() => {
    fetchSections();
  }, [fetchSections]);

  const displaySections = useMemo(() => {
    if (
      value &&
      selectedSection &&
      selectedSection.id === value &&
      !sections.some((s) => s.id === value)
    ) {
      return [selectedSection, ...sections];
    }
    return sections;
  }, [sections, selectedSection, value]);

  const hasMatchedValue = Boolean(
    value && displaySections.some((s) => s.id === value),
  );

  const collection = useMemo(
    () =>
      createListCollection({
        items: displaySections,
        itemToValue: (item) => item.id,
        itemToString: (item) => `${item.course.code} — ${item.sectionCode}`,
      }),
    [displaySections],
  );

  const displayPlaceholder = error
    ? "Couldn't load sections"
    : loading && !hasMatchedValue
      ? "Loading..."
      : placeholder;

  return (
    <Select
      key={hasMatchedValue ? `matched-${value}` : "unmatched"}
      value={value ? [value] : undefined}
      onValueChange={(details) => {
        const next = details.value[0] ?? "";
        onValueChange?.(next);
        // NOTE: clearing fires only onValueChange — onSectionChange carries a
        // picked row, so there is nothing to back-fill on clear.
        const picked = displaySections.find((s) => s.id === next);
        if (picked) onSectionChange?.(picked);
      }}
      disabled={disabled || (loading && !hasMatchedValue)}
      collection={collection}
    >
      <SelectTrigger className={className} showClear>
        <SelectValue placeholder={displayPlaceholder} />
      </SelectTrigger>
      <SelectContent>
        {loading && displaySections.length === 0 && (
          <div className="p-3 text-center text-xs text-muted-foreground">
            Loading class sections…
          </div>
        )}

        {!loading && error && (
          <div className="p-3 text-center text-xs text-destructive">
            Couldn&apos;t load sections ({error})
          </div>
        )}

        {!loading && !error && displaySections.length === 0 && (
          <div className="p-3 text-center text-xs text-muted-foreground">
            No class sections found
          </div>
        )}

        {displaySections.map((s) => (
          <SelectItem key={s.id} item={s}>
            {s.course.code} — {s.sectionCode}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
