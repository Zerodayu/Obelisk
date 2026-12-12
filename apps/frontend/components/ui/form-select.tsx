"use client";

import { createListCollection } from "@ark-ui/react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface FormSelectOption {
  value: string;
  label: string;
  /** When present, options are rendered under a labeled group heading. */
  group?: string;
}

interface FormSelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Mark as required for assistive tech; visual `*` is rendered by the caller. */
  required?: boolean;
  /** Sync the error state to assistive tech (`aria-invalid`) while invalid. */
  invalid?: boolean;
  /** Id of the error message linked via `aria-describedby` while invalid. */
  describedBy?: string;
}

/**
 * Lightweight static-option select built on the Ark UI Select primitive.
 * Wraps the common `createListCollection` + `Select` pattern used in form
 * tables so each call-site stays concise.
 */
export function FormSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  disabled,
  className,
  required,
  invalid,
  describedBy,
}: FormSelectProps) {
  const collection = createListCollection({
    items: options,
    itemToValue: (item) => item.value,
    itemToString: (item) => item.label,
  });

  return (
    <Select
      value={value ? [value] : undefined}
      onValueChange={(details) => onValueChange?.(details.value[0] ?? "")}
      disabled={disabled}
      collection={collection}
      required={required}
    >
      <SelectTrigger
        aria-describedby={invalid ? describedBy : undefined}
        aria-invalid={invalid || undefined}
        className={className}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.some((opt) => opt.group)
          ? [...new Set(options.map((opt) => opt.group ?? ""))].map((group) => (
              <SelectGroup key={group}>
                {group ? <SelectGroupLabel>{group}</SelectGroupLabel> : null}
                {options
                  .filter((opt) => (opt.group ?? "") === group)
                  .map((opt) => (
                    <SelectItem key={`${group}-${opt.value}`} item={opt}>
                      {opt.label}
                    </SelectItem>
                  ))}
              </SelectGroup>
            ))
          : options.map((opt) => (
              <SelectItem key={opt.value} item={opt}>
                {opt.label}
              </SelectItem>
            ))}
      </SelectContent>
    </Select>
  );
}
