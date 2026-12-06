"use client";

import { createListCollection } from "@ark-ui/react";
import { useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { termsAtom } from "@/lib/store/atoms/academic";

interface TermSelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

function formatTermOption(t: {
  schoolYear: string;
  semester: string;
  isActive?: boolean;
}) {
  const sem = t.semester.toLowerCase().includes("sem")
    ? t.semester
    : `Sem ${t.semester}`;
  return `${t.schoolYear} — ${sem}${t.isActive ? " (Active)" : ""}`;
}

export function TermSelect({
  value,
  onValueChange,
  disabled,
  className,
  placeholder = "Select term",
}: TermSelectProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const terms = useAtomValue(termsAtom);
  const visibleTerms = mounted ? terms : [];
  const activeValue = mounted && value ? value : undefined;

  const hasMatch = Boolean(
    activeValue && visibleTerms.some((t) => t.id === activeValue),
  );

  const collection = createListCollection({
    items: visibleTerms,
    itemToValue: (item) => item.id,
    itemToString: formatTermOption,
  });

  return (
    <Select
      key={hasMatch ? `matched-${activeValue}` : "unmatched"}
      value={activeValue ? [activeValue] : undefined}
      onValueChange={(details) => onValueChange?.(details.value[0] ?? "")}
      disabled={disabled}
      collection={collection}
    >
      <SelectTrigger className={className} showClear>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {visibleTerms.map((t) => (
          <SelectItem key={t.id} item={t}>
            {formatTermOption(t)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
