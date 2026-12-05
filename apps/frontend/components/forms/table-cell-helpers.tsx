"use client";

import { ExpandIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";

type PillVariant =
	| "success-light"
	| "destructive-light"
	| "warning-light"
	| "outline"
	| "secondary";

const STATUS_KEY_HINTS = [
	"status",
	"met",
	"submitted",
	"complete",
	"decision",
	"recommendation",
	"compliant",
	"gap",
	"capa",
	"benchmark",
	"review",
	"overdue",
];

const RISK_TRUE_KEYS = ["gap", "overdue", "risk", "declining"];

export function isStatusColumnKey(key?: string): boolean {
	if (!key) return false;
	const lower = key.toLowerCase();
	return STATUS_KEY_HINTS.some((hint) => lower.includes(hint));
}

export function statusPillSpec(
	value: unknown,
	columnKey?: string,
): { label: string; variant: PillVariant } | null {
	if (typeof value === "boolean") {
		if (!isStatusColumnKey(columnKey)) return null;
		const keyLower = (columnKey ?? "").toLowerCase();
		const isRisk = RISK_TRUE_KEYS.some((hint) => keyLower.includes(hint));
		if (value) {
			return {
				label: isRisk ? "Yes · Flagged" : "Yes",
				variant: isRisk ? "destructive-light" : "success-light",
			};
		}
		return {
			label: isRisk ? "No" : "No",
			variant: isRisk ? "success-light" : "destructive-light",
		};
	}

	if (typeof value !== "string") return null;
	const normalized = value.trim();
	if (!normalized) return null;
	const upper = normalized.toUpperCase();

	if (
		upper === "MET" ||
		upper === "APPROVED" ||
		upper === "CLOSED" ||
		upper === "DONE" ||
		upper === "ON TRACK" ||
		upper === "PASS" ||
		upper === "FULLY" ||
		upper === "RETAIN" ||
		upper === "CONFIRMED"
	) {
		return { label: upper, variant: "success-light" };
	}

	if (
		upper === "NOT MET" ||
		upper === "OVERDUE" ||
		upper === "UNRESOLVED" ||
		upper === "NOT_IMPLEMENTED" ||
		upper === "DISMISSED" ||
		upper === "REPLACE/REMOVE" ||
		upper === "HIGH RISK"
	) {
		return { label: upper.replaceAll("_", " "), variant: "destructive-light" };
	}

	if (
		upper === "OPEN" ||
		upper === "OPEN_REASSESS" ||
		upper === "OPEN_NOT_IMPLEMENTED" ||
		upper.startsWith("OPEN —") ||
		upper === "ONGOING" ||
		upper === "PARTIAL" ||
		upper === "PARTIALLY" ||
		upper === "PENDING" ||
		upper === "PENDING_REVIEW" ||
		upper === "AT-RISK" ||
		upper === "EARLY WARNING" ||
		upper === "REVISE WORDING" ||
		upper === "STUDY"
	) {
		const label =
			upper === "OPEN_REASSESS"
				? "OPEN · Re-assess"
				: upper === "OPEN_NOT_IMPLEMENTED"
					? "OPEN · Not Impl."
					: upper === "PENDING_REVIEW"
						? "PENDING"
						: upper;
		return { label, variant: "warning-light" };
	}

	if (upper === "NOT AVAILABLE" || upper === "N/A") {
		return { label: upper, variant: "outline" };
	}

	return null;
}

export function CompactStatusPill({
	value,
	columnKey,
}: {
	value: unknown;
	columnKey?: string;
}) {
	const spec = statusPillSpec(value, columnKey);
	if (!spec) return null;
	return (
		<Badge className="whitespace-nowrap" radius="full" variant={spec.variant}>
			{spec.label}
		</Badge>
	);
}

/**
 * Truncates long narrative text in dense oversight tables to one line and
 * provides a clean slide-over drawer to inspect the complete text without horizontal scroll.
 */
export function TruncatedCellText({
	text,
	title = "Cell Detail",
	limit = 72,
}: {
	text: string;
	title?: string;
	limit?: number;
}) {
	const [open, setOpen] = useState(false);
	const clean = text.trim();
	const needsTruncate = clean.length > limit || clean.includes("\n");

	if (!needsTruncate) {
		return <span className="tabular-nums">{clean}</span>;
	}

	return (
		<>
			<div className="flex max-w-xs items-center gap-1.5">
				<span className="line-clamp-1 text-foreground" title={clean}>
					{clean}
				</span>
				<Button
					aria-label={`Expand ${title}`}
					className="text-muted-foreground hover:text-foreground h-6 shrink-0 px-1.5 text-xs"
					onClick={() => setOpen(true)}
					size="xs"
					type="button"
					variant="ghost"
				>
					<ExpandIcon className="size-3" />
				</Button>
			</div>
			<Sheet onOpenChange={setOpen} open={open}>
				<SheetContent side="right">
					<SheetHeader>
						<SheetTitle>{title}</SheetTitle>
						<SheetDescription>Full cell narrative content</SheetDescription>
					</SheetHeader>
					<div className="p-4 text-sm whitespace-pre-wrap text-foreground">
						{clean}
					</div>
				</SheetContent>
			</Sheet>
		</>
	);
}
