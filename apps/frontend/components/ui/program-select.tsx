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
import { programsAtom } from "@/lib/store/atoms/academic";

interface ProgramSelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export function ProgramSelect({
  value,
  onValueChange,
  disabled,
  className,
  placeholder = "Select program",
}: ProgramSelectProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const programs = useAtomValue(programsAtom);
  const visiblePrograms = mounted ? programs : [];
  const activeValue = mounted && value ? value : undefined;

  const hasMatch = Boolean(
    activeValue && visiblePrograms.some((p) => p.id === activeValue),
  );

  const collection = createListCollection({
    items: visiblePrograms,
    itemToValue: (item) => item.id,
    itemToString: (item) =>
      item.name && item.name !== item.code
        ? `${item.code} — ${item.name}`
        : item.code,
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
        {visiblePrograms.map((p) => (
          <SelectItem key={p.id} item={p}>
            {p.name && p.name !== p.code ? `${p.code} — ${p.name}` : p.code}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
