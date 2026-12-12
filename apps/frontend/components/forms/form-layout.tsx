"use client";

import {
	humanizeKey,
	SubmissionValue,
} from "@/components/submissions/submission-value";
import { Checkbox } from "@/components/ui/checkbox";
import {
	formatSignatureTimestamp,
	readSignatureName,
	resolveDigitalSignature,
} from "@/lib/forms/digital-signature";
import type {
	ChecklistItem,
	Column,
	Field,
	FormLayout,
	LayoutBlock,
	Section,
	SignatureSlot,
	TableSpec,
} from "@/lib/forms/layouts";
import { unconsumedFormData } from "@/lib/forms/layouts/unconsumed";

import {
	CompactStatusPill,
	statusPillSpec,
	TruncatedCellText,
} from "./table-cell-helpers";

/**
 * Read-only renderer for a form's submission layout. Driven entirely by the
 * registry in `lib/forms/layouts` so the inline filed view shows the manual's own
 * sections instead of a raw key dump.
 *
 * Edit previews show unclaimed keys under "Other filed data"; strict filed
 * manuals omit that diagnostic appendix and render only reference content.
 */

/** Internal payload keys that are plumbing, not form content. */
export const INTERNAL_KEYS = new Set([
	"id",
	"_id",
	"status",
	"formSubmissionId",
	"classSectionId",
	"programId",
	"termId",
	"computationRunId",
	"generatedAt",
	"__manual",
	"__source",
	"__sourcesSeeded",
	"__sourceSignatureKeys",
	"__sourceSignatureNames",
	"__digitalSignatures",
	"__signatures",
]);

export function getPath(data: unknown, path: string): unknown {
	let current: unknown = data;
	for (const key of path.split(".")) {
		if (current === null || typeof current !== "object") return undefined;
		current = Array.isArray(current)
			? /^\d+$/.test(key)
				? current[Number(key)]
				: undefined
			: (current as Record<string, unknown>)[key];
	}
	return current;
}

export function columnValue(
	row: Record<string, unknown>,
	column: Column,
): unknown {
	if (column.arrayMatch) {
		const match = column.arrayMatch;
		const rows = getPath(row, match.path);
		if (!Array.isArray(rows)) return undefined;
		const item = rows.find(
			(entry) =>
				typeof entry === "object" &&
				entry !== null &&
				String(getPath(entry, match.key)) === String(match.value),
		);
		if (typeof item !== "object" || item === null) return undefined;
		const values = match.fields
			.map((field) => getPath(item, field))
			.filter((value) => value !== null && value !== undefined && value !== "")
			.map((value) =>
				Array.isArray(value) ? value.join(", ") : String(value),
			);
		return values.join(match.joinWith ?? " ");
	}
	if (column.joinKeys) {
		return column.joinKeys
			.map((key) => getPath(row, key))
			.filter((value) => value !== null && value !== undefined && value !== "")
			.map((value) => String(value))
			.join(column.joinWith ?? " / ");
	}
	if (!column.valueKey) return getPath(row, column.key);
	const value = getPath(row, column.valueKey);
	if (column.checkedValue === undefined) return value;
	return String(value) === String(column.checkedValue);
}

function isPrimitive(value: unknown): boolean {
	return (
		value === null ||
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "boolean"
	);
}

function matrixRows(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value)
		? value.filter(
				(row): row is Record<string, unknown> =>
					typeof row === "object" && row !== null && !Array.isArray(row),
			)
		: [];
}

function MatrixView({ value, strict }: { value: unknown; strict: boolean }) {
	const rows = matrixRows(value);
	if (rows.length === 0)
		return strict ? null : <span className="text-muted-foreground">—</span>;
	return (
		<div className="overflow-x-auto rounded-2xl border">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						<th className="px-2 py-1.5 font-medium">PLO</th>
						<th className="px-2 py-1.5 font-medium">Stage</th>
						<th className="px-2 py-1.5 font-medium">CLOs</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row, index) => (
						<tr className="border-b last:border-0" key={index}>
							<td className="px-2 py-1.5">
								{strict
									? String(row.ploCode ?? "")
									: String(row.ploCode ?? "—")}
							</td>
							<td className="px-2 py-1.5 font-medium">
								{row.stage
									? String(row.stage).toUpperCase()
									: strict
										? ""
										: "—"}
							</td>
							<td className="px-2 py-1.5">
								{Array.isArray(row.cloCodes)
									? row.cloCodes.join(", ")
									: strict
										? String(row.cloCodes ?? "")
										: String(row.cloCodes ?? "—")}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** Filed manual cells stay blank when empty and never fall back to raw JSON. */
function FiledValue({ value }: { value: unknown }) {
	if (value === null || value === undefined || value === "") return null;
	if (isPrimitive(value)) {
		if (typeof value === "boolean") {
			return (
				<span role="img" aria-label={value ? "Checked" : "Unchecked"}>
					{value ? "☒" : "☐"}
				</span>
			);
		}
		return (
			<span className="whitespace-pre-line tabular-nums">{String(value)}</span>
		);
	}
	if (Array.isArray(value)) {
		if (value.length === 0) return null;
		if (value.every(isPrimitive)) {
			return <span>{value.map((item) => String(item ?? "")).join(", ")}</span>;
		}
		const rows = matrixRows(value);
		if (rows.length > 0) {
			const columns = Array.from(
				new Set(rows.flatMap((row) => Object.keys(row))),
			);
			return (
				<div className="overflow-x-auto rounded-2xl border">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b text-left">
								{columns.map((column) => (
									<th className="px-2 py-1.5 font-medium" key={column}>
										{humanizeKey(column)}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row, index) => (
								<tr className="border-b last:border-0" key={index}>
									{columns.map((column) => (
										<td className="px-2 py-1.5 align-top" key={column}>
											<FiledValue value={row[column]} />
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			);
		}
		return (
			<div className="space-y-2">
				{value.map((item, index) => (
					<FiledValue key={index} value={item} />
				))}
			</div>
		);
	}
	const entries = Object.entries(value as Record<string, unknown>).filter(
		([, item]) => item !== null && item !== undefined && item !== "",
	);
	if (entries.length === 0) return null;
	return (
		<table className="w-full text-sm">
			<tbody>
				{entries.map(([key, item]) => (
					<tr className="border-b last:border-0" key={key}>
						<td className="text-muted-foreground w-40 px-2 py-1.5 align-top font-medium">
							{humanizeKey(key)}
						</td>
						<td className="px-2 py-1.5 align-top">
							<FiledValue value={item} />
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

/** Format a stored primitive for display; anything else goes to `SubmissionValue`. */
export function renderValue(
	value: unknown,
	format: Column["format"],
	suffix?: string,
	strict = false,
	columnKey?: string,
	columnLabel?: string,
) {
	if (value === null || value === undefined || (strict && value === "")) {
		return strict ? null : <span className="text-muted-foreground">—</span>;
	}
	if (format === "matrix") return <MatrixView strict={strict} value={value} />;
	if (!isPrimitive(value)) {
		return strict ? (
			<FiledValue value={value} />
		) : (
			<SubmissionValue value={value} />
		);
	}

	if (format === "date" && typeof value === "string") {
		const date = new Date(value);
		if (!Number.isNaN(date.getTime())) {
			return (
				<span className="whitespace-nowrap tabular-nums">
					{date.toLocaleDateString(strict ? "en-US" : undefined, {
						day: strict ? "2-digit" : "numeric",
						month: strict ? "2-digit" : "short",
						year: "numeric",
					})}
				</span>
			);
		}
	}
	if (!strict && statusPillSpec(value, columnKey)) {
		return <CompactStatusPill columnKey={columnKey} value={value} />;
	}
	if (typeof value === "boolean") {
		return strict ? (
			<span role="img" aria-label={value ? "Checked" : "Unchecked"}>
				{value ? "☒" : "☐"}
			</span>
		) : (
			<span>{value ? "Yes" : "No"}</span>
		);
	}
	if (format === "yesNo" && typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		if (["true", "yes", "y", "1"].includes(normalized)) {
			return strict ? (
				<span role="img" aria-label="Checked">
					☒
				</span>
			) : (
				<span>Yes</span>
			);
		}
		if (["false", "no", "n", "0"].includes(normalized)) {
			return strict ? (
				<span role="img" aria-label="Unchecked">
					☐
				</span>
			) : (
				<span>No</span>
			);
		}
	}

	// NOTE: `percent` implies the unit; `suffix` is for anything else.
	const unit = format === "percent" ? "%" : (suffix ?? "");
	const text = `${String(value)}${unit}`;

	if (!strict && !unit) {
		return (
			<TruncatedCellText text={text} title={columnLabel ?? "Field Detail"} />
		);
	}

	return (
		<span className="break-words whitespace-pre-line tabular-nums">{text}</span>
	);
}

/** Arrays render row-per-record; records render as key/value rows. */
function toRows(value: unknown): Record<string, unknown>[] {
	if (Array.isArray(value)) {
		return value.filter(
			(row): row is Record<string, unknown> =>
				typeof row === "object" && row !== null && !Array.isArray(row),
		);
	}
	if (typeof value === "object" && value !== null) {
		return Object.entries(value)
			.filter(([, v]) => v !== null && v !== undefined)
			.map(([key, v]) => ({ key: humanizeKey(key), value: v }));
	}
	return [];
}

export interface TableRowEntry {
	row: Record<string, unknown>;
	index: number;
}

/** Keep original array indexes so grouped editing writes back to the right row. */
export function tableRowEntries(value: unknown): TableRowEntry[] {
	if (Array.isArray(value)) {
		return value.flatMap((row, index) =>
			typeof row === "object" && row !== null && !Array.isArray(row)
				? [{ row: row as Record<string, unknown>, index }]
				: [],
		);
	}
	return toRows(value).map((row, index) => ({ row, index }));
}

export function groupTableRows(value: unknown, spec: TableSpec) {
	const entries = tableRowEntries(value).filter(
		(entry) =>
			!spec.groupValue ||
			String(entry.row[spec.groupBy ?? ""] ?? "") === spec.groupValue,
	);
	if (!spec.groupBy) return [{ label: "", entries }];

	const groups = new Map<string, TableRowEntry[]>();
	for (const entry of entries) {
		const key = String(entry.row[spec.groupBy] ?? "");
		groups.set(key, [...(groups.get(key) ?? []), entry]);
	}
	return [...groups].map(([key, rows]) => ({
		label: spec.groupLabels?.[key] ?? (key || "Other"),
		entries: rows,
	}));
}

/** NOTE: every path-backed table shows at least this many rows; filled tables never gain extra blank rows. */
export const MIN_VISIBLE_TABLE_ROWS = 3;

/** NOTE: an explicit `blankRows` overrides the minimum; `0` disables padding. */
export function tableRowMinimum(spec: TableSpec): number {
	return spec.blankRows ?? MIN_VISIBLE_TABLE_ROWS;
}

function isEmptyCell(value: unknown, column: Column): boolean {
	if (value === null || value === undefined) return true;
	// NOTE: derived checkboxes render an unchecked box for false, so false means unfilled there.
	if (column.checkedValue !== undefined && value === false) return true;
	if (column.format === "yesNo" && value === false) return true;
	if (typeof value === "string") return value.trim() === "";
	if (Array.isArray(value)) return value.length === 0;
	return false;
}

/** NOTE: generated rows (readOnlyWhenTrue) are never blank, even when their cells render empty. */
export function isBlankTableRow(
	row: Record<string, unknown>,
	columns: Column[],
	spec?: TableSpec,
): boolean {
	if (spec?.readOnlyWhenTrue && row[spec.readOnlyWhenTrue] === true)
		return false;
	// NOTE: a columnless table has nothing to judge blankness by — keep its rows.
	if (columns.length === 0) return false;
	// NOTE: `hideWhenAllBlank` narrows the judge columns (e.g. §1.1 identity cols don't count).
	const judgeColumns = spec?.hideWhenAllBlank?.length
		? columns.filter((column) => spec.hideWhenAllBlank?.includes(column.key))
		: columns;
	if (judgeColumns.length === 0) return false;
	return judgeColumns.every((column) =>
		isEmptyCell(columnValue(row, column), column),
	);
}

/** NOTE: only trailing blank rows trim — a blank between filled rows may be structural. */
export function trimTrailingBlankTableRows(
	entries: TableRowEntry[],
	columns: Column[],
	spec?: TableSpec,
): TableRowEntry[] {
	let end = entries.length;
	while (end > 0 && isBlankTableRow(entries[end - 1].row, columns, spec))
		end -= 1;
	return entries.slice(0, end);
}

/** NOTE: trim trailing blanks, then pad the total up to the minimum row count. */
export function visibleTableRows(
	entries: TableRowEntry[],
	spec: TableSpec,
	columns: Column[],
): TableRowEntry[] {
	const trimmed = trimTrailingBlankTableRows(entries, columns, spec);
	const padding = Math.max(0, tableRowMinimum(spec) - trimmed.length);
	return [
		...trimmed,
		...Array.from({ length: padding }, (_, index) => ({
			row: {},
			index: entries.length + index,
		})),
	];
}

export function tableRows(value: unknown, spec: TableSpec): unknown {
	if (!spec.rowPath) return value;
	const keys = spec.rowPath.split(".");
	const descend = (
		current: unknown,
		index: number,
		inherited: Record<string, unknown>,
	): unknown[] => {
		if (Array.isArray(current)) {
			return current.flatMap((item) => descend(item, index, inherited));
		}
		if (index === keys.length) {
			return typeof current === "object" && current !== null
				? [{ ...inherited, ...(current as Record<string, unknown>) }]
				: [];
		}
		if (typeof current !== "object" || current === null) return [];
		const record = current as Record<string, unknown>;
		return descend(record[keys[index]], index + 1, { ...inherited, ...record });
	};
	return descend(value, 0, {});
}

function TableBody({
	entries,
	spec,
	strict,
	padToMinimum = false,
}: {
	entries: TableRowEntry[];
	spec: TableSpec;
	strict: boolean;
	// NOTE: only path-backed array tables trim/pad; static manual rows render verbatim.
	padToMinimum?: boolean;
}) {
	const columns = (
		strict && spec.filedColumns ? spec.filedColumns : spec.columns
	).map((column) => {
		if (column.source) return column;
		const source = spec.columns.find((item) => item.key === column.key)?.source;
		return source ? { ...column, source } : column;
	});
	const rows = padToMinimum
		? visibleTableRows(entries, spec, columns)
		: entries;
	return (
		<div className="overflow-x-auto rounded-2xl border">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						{columns.map((column) => (
							<th
								className="px-3 py-2 pr-4 font-medium whitespace-nowrap"
								key={column.key}
							>
								{column.label}
								{strict && column.source ? (
									<span className="block text-xs font-normal">
										{column.source}
									</span>
								) : null}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map(({ row, index }) => (
						<tr className="border-b last:border-0" key={index}>
							{columns.map((column) => (
								<td className="px-3 py-1.5 pr-3 align-middle" key={column.key}>
									{renderValue(
										columnValue(row, column),
										column.format,
										column.suffix,
										strict,
										column.key,
										column.label,
									)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export function DataTable({
	data,
	spec,
	strict = false,
}: {
	data: unknown;
	spec: TableSpec;
	strict?: boolean;
}) {
	const path = strict && spec.filedPath ? spec.filedPath : spec.path;
	const stored = path ? getPath(data, path) : spec.staticRows;
	// NOTE: record-shaped tables (non-array stored value) keep their rows verbatim.
	const padToMinimum =
		Boolean(path) &&
		(spec.rowPath !== undefined ||
			stored === undefined ||
			stored === null ||
			Array.isArray(stored));
	const value = tableRows(stored, spec);
	const grouped = groupTableRows(value, spec);
	const groups =
		strict && grouped.length === 0 ? [{ label: "", entries: [] }] : grouped;
	const hasRows = groups.some((group) => group.entries.length > 0);

	return (
		<div className="space-y-1.5">
			{spec.title ? (
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					{spec.title}
				</p>
			) : null}
			{!hasRows && !strict ? (
				<p className="text-muted-foreground text-sm">
					{spec.emptyText ?? "No entries filed"}
				</p>
			) : (
				groups.map((group) => (
					<div className="space-y-1.5" key={group.label}>
						{spec.groupBy ? (
							<h5 className="text-sm font-medium">{group.label}</h5>
						) : null}
						<TableBody
							entries={group.entries}
							padToMinimum={padToMinimum}
							spec={spec}
							strict={strict}
						/>
					</div>
				))
			)}
		</div>
	);
}

function FieldRow({
	data,
	field,
	strict,
}: {
	data: unknown;
	field: Field;
	strict: boolean;
}) {
	return (
		<div className="flex items-start gap-4 py-1.5">
			<dt className="text-muted-foreground w-48 shrink-0 text-sm font-medium">
				{field.label}
				{strict && field.source ? (
					<span className="block text-xs font-normal">{field.source}</span>
				) : null}
			</dt>
			<dd className="min-w-0 flex-1 text-sm">
				{renderValue(
					getPath(data, field.key),
					field.format,
					field.suffix,
					strict,
				)}
			</dd>
		</div>
	);
}

export function LayoutHeading({
	layout,
	strict = false,
}: {
	layout: FormLayout;
	strict?: boolean;
}) {
	return (
		<div className="space-y-2">
			{strict ? null : (
				<h3 className="text-base font-semibold">{layout.title}</h3>
			)}
			{strict && layout.metadata?.length ? (
				<dl className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-xs">
					{layout.metadata.map((item) => (
						<div className="flex gap-1.5" key={item.label}>
							<dt>{item.label}:</dt>
							<dd className="text-foreground font-medium">{item.value}</dd>
						</div>
					))}
				</dl>
			) : null}
			{layout.purpose && !strict ? (
				<p className="text-muted-foreground text-sm">{layout.purpose}</p>
			) : null}
		</div>
	);
}

/** Ordered blocks win; legacy fields/tables become one fallback sequence. */
export function layoutSectionBlocks(section: Section): LayoutBlock[] {
	if (section.blocks?.length) return section.blocks;
	return [
		...(section.fields?.length
			? [{ type: "fields" as const, fields: section.fields }]
			: []),
		...(section.checklist?.length
			? [{ type: "checklist" as const, items: section.checklist }]
			: []),
		...(section.notes?.map((text) => ({ type: "note" as const, text })) ?? []),
		...(section.tables?.map((table) => ({ type: "table" as const, table })) ??
			[]),
	];
}

export function LayoutSectionHeading({ section }: { section: Section }) {
	const level = section.headingLevel ?? 4;
	const Heading = level === 3 ? "h3" : level === 5 ? "h5" : "h4";
	return (
		<div className="space-y-0.5">
			<Heading className="text-sm font-semibold">{section.title}</Heading>
			{section.description ? (
				<p className="text-muted-foreground text-xs">{section.description}</p>
			) : null}
		</div>
	);
}

export function ChecklistView({
	data,
	items,
	strict = false,
}: {
	data: unknown;
	items: ChecklistItem[];
	strict?: boolean;
}) {
	if (!items.length) return null;
	return (
		<ul className="space-y-1.5">
			{items.map((item) => {
				const checked = getPath(data, item.key) === true;
				return (
					<li className="flex items-start gap-2 text-sm" key={item.key}>
						{strict ? (
							<span role="img" aria-label={checked ? "Checked" : "Unchecked"}>
								{checked ? "☒" : "☐"}
							</span>
						) : (
							<Checkbox checked={checked} disabled />
						)}
						<span>
							{item.label}
							{strict && item.source ? (
								<span className="text-muted-foreground block text-xs">
									{item.source}
								</span>
							) : null}
						</span>
					</li>
				);
			})}
		</ul>
	);
}

export function SignatureBlock({
	data,
	signatures,
	strict = false,
}: {
	data: unknown;
	signatures?: SignatureSlot[];
	strict?: boolean;
}) {
	if (!signatures?.length) return null;
	const value = (key: string | undefined, date = false) => {
		const stored = key ? getPath(data, key) : undefined;
		if (stored === null || stored === undefined || stored === "") {
			return strict ? "" : "________________";
		}
		if (date && typeof stored === "string") {
			const parsed = new Date(stored);
			if (!Number.isNaN(parsed.getTime())) {
				return parsed.toLocaleDateString("en-US", {
					day: "2-digit",
					month: "2-digit",
					year: "numeric",
				});
			}
		}
		const nameText = readSignatureName(stored);
		return nameText || (strict ? "" : "________________");
	};
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			{signatures.map((slot) => {
				const sig = resolveDigitalSignature(data, slot);
				const printedName = sig.name || value(slot.nameKey);
				const signedStamp = formatSignatureTimestamp(sig.signedAt);
				return (
					<div
						className="space-y-1.5 rounded-2xl border p-3 text-sm"
						key={slot.role}
					>
						<p className="font-medium">{slot.role}</p>
						<p>Name: {printedName}</p>
						{slot.secondaryNameKey ? (
							<p>
								{slot.secondaryLabel ?? "Name"}: {value(slot.secondaryNameKey)}
							</p>
						) : null}
						{slot.designationKey ? (
							<p>Designation: {value(slot.designationKey)}</p>
						) : null}
						<div className="border-border bg-background flex items-start gap-2 rounded-xl border px-2.5 py-2 text-xs">
							<Checkbox
								aria-label={`${slot.role} digital sign-off`}
								checked={sig.signed}
								className="mt-0.5"
								disabled
							/>
							<div className="min-w-0 space-y-0.5">
								{sig.signed ? (
									<>
										<p className="text-success font-medium">
											Digitally signed by {sig.name || printedName}
										</p>
										{signedStamp ? (
											<p className="text-muted-foreground">{signedStamp}</p>
										) : null}
									</>
								) : sig.returned ? (
									<p className="text-warning font-medium">
										Returned for revision
										{sig.returnedBy ? ` by ${sig.returnedBy}` : ""}
									</p>
								) : (
									<p className="text-muted-foreground">
										Awaiting {sig.expectedRole} digital sign-off
									</p>
								)}
							</div>
						</div>
						{slot.dateKey ? <p>Date: {value(slot.dateKey, true)}</p> : null}
					</div>
				);
			})}
		</div>
	);
}

function LayoutBlocksView({
	data,
	blocks,
	strict,
}: {
	data: unknown;
	blocks: LayoutBlock[];
	strict: boolean;
}) {
	return (
		<>
			{blocks.map((block, index) => {
				if (block.type === "fields") {
					if (!block.fields.length) return null;
					const useSummaryGrid =
						!strict &&
						block.fields.length >= 2 &&
						block.fields.every(
							(f) =>
								!f.multiline && f.format !== "matrix" && f.format !== "json",
						);
					if (useSummaryGrid) {
						return (
							<dl
								className="border-border bg-background grid gap-4 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-3"
								key={`fields-${index}`}
							>
								{block.fields.map((field) => (
									<div className="space-y-0.5" key={field.key}>
										<dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
											{field.label}
										</dt>
										<dd className="text-foreground text-sm font-medium">
											{renderValue(
												getPath(data, field.key),
												field.format,
												field.suffix,
												strict,
											)}
										</dd>
									</div>
								))}
							</dl>
						);
					}
					return (
						<dl className="divide-y" key={`fields-${index}`}>
							{block.fields.map((field) => (
								<FieldRow
									data={data}
									field={field}
									key={field.key}
									strict={strict}
								/>
							))}
						</dl>
					);
				}
				if (block.type === "table") {
					if (strict && block.table.hiddenInFiled) return null;
					return (
						<DataTable
							data={data}
							key={block.table.path ?? block.table.title ?? index}
							spec={block.table}
							strict={strict}
						/>
					);
				}
				if (block.type === "checklist") {
					return (
						<ChecklistView
							data={data}
							items={block.items}
							key={`checklist-${index}`}
							strict={strict}
						/>
					);
				}
				return (
					<p className="text-muted-foreground text-sm" key={`note-${index}`}>
						{block.text}
					</p>
				);
			})}
		</>
	);
}

export function FormLayoutView({
	data,
	layout,
	strict = false,
}: {
	data: unknown;
	layout: FormLayout;
	strict?: boolean;
}) {
	// NOTE: edit previews keep unclaimed values visible; filed manuals show only
	// the reference document and never append a raw-data dump.
	const extra = strict
		? []
		: Object.entries(unconsumedFormData(data, layout) ?? {}).filter(
				([key]) => !INTERNAL_KEYS.has(key),
			);

	return (
		<section className="bg-card space-y-5 rounded-2xl border p-5 shadow-sm sm:p-6">
			<LayoutHeading layout={layout} strict={strict} />

			{layout.sections.map((section, index) => (
				<div
					className={index === 0 ? "space-y-3" : "space-y-3 border-t pt-5"}
					key={`${section.title}-${index}`}
				>
					<LayoutSectionHeading section={section} />
					<LayoutBlocksView
						data={data}
						blocks={layoutSectionBlocks(section)}
						strict={strict}
					/>
					<SignatureBlock
						data={data}
						signatures={section.signatures}
						strict={strict}
					/>
				</div>
			))}

			{extra.length > 0 ? (
				<div className="space-y-3 border-t pt-5">
					<h4 className="text-sm font-semibold">Other filed data</h4>
					<dl className="divide-y">
						{extra.map(([key, value]) => (
							<div className="flex items-start gap-4 py-1.5" key={key}>
								<dt className="text-muted-foreground w-48 shrink-0 text-sm font-medium">
									{humanizeKey(key)}
								</dt>
								<dd className="min-w-0 flex-1 text-sm">
									<SubmissionValue value={value} />
								</dd>
							</div>
						))}
					</dl>
				</div>
			) : null}
		</section>
	);
}
