"use client";

import { useAtomValue } from "jotai";
import {
	AlertCircleIcon,
	BookOpenIcon,
	CheckIcon,
	ChevronDownIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	FileTextIcon,
	HelpCircleIcon,
	PlusIcon,
	Trash2Icon,
} from "lucide-react";
import { type ReactNode, useContext, useEffect, useRef, useState } from "react";

import { InsideKioskContext } from "@/components/kiosk/kiosk-context";
import { Badge } from "@/components/reui/badge";
import { humanizeKey } from "@/components/submissions/submission-value";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { fieldRoleKind, roleUserOptionsFor } from "@/lib/forms/role-users";
import {
	isRequiredSelectionColumn,
	type FormValidationSummaryItem,
} from "@/lib/forms/validation";
import { roleUserOptionsAtom } from "@/lib/store/atoms/role-users";
import { userAtom } from "@/lib/store/atoms/user";

import {
	columnValue,
	DataTable,
	FormLayoutView,
	getPath,
	groupTableRows,
	isBlankTableRow,
	LayoutSectionHeading,
	layoutSectionBlocks,
	renderValue,
	tableRowEntries,
	tableRowMinimum,
	trimTrailingBlankTableRows,
	type TableRowEntry,
} from "./form-layout";

/** Immutably write a dotted path, creating missing object/array containers. */
function setPath(data: unknown, path: string, value: unknown): unknown {
	const keys = path.split(".");
	const root: Record<string, unknown> | unknown[] = Array.isArray(data)
		? [...data]
		: { ...(data as Record<string, unknown> | undefined) };
	let current: Record<string, unknown> | unknown[] = root;

	for (let index = 0; index < keys.length - 1; index++) {
		const key = keys[index];
		const nextKey = keys[index + 1];
		const existing = (current as Record<string, unknown>)[key];
		const next: Record<string, unknown> | unknown[] =
			existing !== null && typeof existing === "object"
				? Array.isArray(existing)
					? [...existing]
					: { ...existing }
				: /^\d+$/.test(nextKey)
					? []
					: {};
		(current as Record<string, unknown>)[key] = next;
		current = next;
	}

	(current as Record<string, unknown>)[keys[keys.length - 1]] = value;
	return root;
}

/** Red asterisk marking a required field; NOTE: enforcement stays in `validateFormLayout` + backend. */
function RequiredMark() {
	return (
		<span aria-hidden="true" className="text-destructive font-semibold">
			*
		</span>
	);
}

function isEditablePrimitive(value: unknown): boolean {
	return (
		value === null ||
		value === undefined ||
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "boolean" ||
		(Array.isArray(value) &&
			value.every(
				(item) =>
					item === null ||
					typeof item === "string" ||
					typeof item === "number" ||
					typeof item === "boolean",
			))
	);
}

export type FieldOptions = Record<
	string,
	Array<{ value: string; label: string }>
>;

function JsonEditor({
	value,
	onChange,
}: {
	value: unknown;
	onChange: (value: unknown) => void;
}) {
	const [text, setText] = useState(() =>
		value == null ? "{}" : JSON.stringify(value, null, 2),
	);

	useEffect(() => {
		setText(value == null ? "{}" : JSON.stringify(value, null, 2));
	}, [value]);

	return (
		<Textarea
			className="min-w-64 font-mono"
			onChange={(event) => {
				const next = event.target.value;
				setText(next);
				try {
					onChange(JSON.parse(next));
				} catch {
					// NOTE: keep partial JSON local until it becomes valid.
				}
			}}
			value={text}
		/>
	);
}

function MatrixEditor({
	value,
	onChange,
}: {
	value: unknown;
	onChange: (value: unknown) => void;
}) {
	const rows = Array.isArray(value)
		? value.filter(
				(row): row is Record<string, unknown> =>
					typeof row === "object" && row !== null && !Array.isArray(row),
			)
		: [];
	const update = (index: number, patch: Record<string, unknown>) =>
		onChange(
			rows.map((row, rowIndex) =>
				rowIndex === index ? { ...row, ...patch } : row,
			),
		);

	return (
		<div className="min-w-80 space-y-2">
			{rows.length > 0 ? (
				<div className="overflow-x-auto rounded-2xl border">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-muted-foreground border-b text-left">
								<th className="px-2 py-1.5 font-medium">PLO</th>
								<th className="px-2 py-1.5 font-medium">Stage</th>
								<th className="px-2 py-1.5 font-medium">CLOs</th>
								<th className="px-2 py-1.5" />
							</tr>
						</thead>
						<tbody>
							{rows.map((row, index) => (
								<tr className="border-b last:border-0" key={index}>
									<td className="px-2 py-1.5">
										<Input
											className="h-8 min-w-24"
											onChange={(event) =>
												update(index, { ploCode: event.target.value })
											}
											value={String(row.ploCode ?? "")}
										/>
									</td>
									<td className="px-2 py-1.5">
										<FormSelect
											className="h-8 w-24"
											onValueChange={(stage) =>
												update(index, {
													stage: stage.trim().toLowerCase() || null,
												})
											}
											options={[
												{ value: "", label: "—" },
												{ value: "i", label: "I" },
												{ value: "p", label: "P" },
												{ value: "d", label: "D" },
											]}
											value={String(row.stage ?? "")
												.trim()
												.toLowerCase()}
										/>
									</td>
									<td className="px-2 py-1.5">
										<Input
											className="h-8 min-w-32"
											onChange={(event) =>
												update(index, {
													cloCodes: event.target.value
														.split(",")
														.map((code) => code.trim())
														.filter(Boolean),
												})
											}
											value={
												Array.isArray(row.cloCodes)
													? row.cloCodes.join(", ")
													: String(row.cloCodes ?? "")
											}
										/>
									</td>
									<td className="px-2 py-1.5">
										<Button
											aria-label="Remove PLO mapping"
											onClick={() =>
												onChange(
													rows.filter((_, rowIndex) => rowIndex !== index),
												)
											}
											type="button"
											variant="ghost"
										>
											<Trash2Icon className="size-4" />
										</Button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : null}
			<Button
				onClick={() =>
					onChange([...rows, { ploCode: "", stage: null, cloCodes: "" }])
				}
				type="button"
				variant="outline"
			>
				<PlusIcon className="size-4" /> Add PLO mapping
			</Button>
		</div>
	);
}

function SignatureEditor({
	data,
	signatures,
	onChange,
}: {
	data: unknown;
	signatures: SignatureSlot[];
	onChange: (path: string, value: unknown) => void;
}) {
	const roleOptions = useAtomValue(roleUserOptionsAtom);
	const currentUser = useAtomValue(userAtom);
	if (!signatures.length) return null;
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			{signatures.map((slot) => {
				// NOTE: combined roles get grouped, labeled options in one dropdown.
				const rawChoices = roleUserOptionsFor(slot.role, roleOptions);
				const choices =
					slot.role.toLowerCase().includes("qa director") &&
					roleOptions.aqau.length > 0 &&
					!rawChoices.some((c) => c.group === "AQAU")
						? [
								...roleOptions.aqau.map((option) => ({
									...option,
									group: "AQAU",
								})),
								...rawChoices,
							]
						: rawChoices;
				const nameValue = slot.nameKey
					? readSignatureName(getPath(data, slot.nameKey))
					: "";
				const sigStatus = resolveDigitalSignature(data, slot);
				const signedStamp = formatSignatureTimestamp(sigStatus.signedAt);
				// NOTE: a seeded/typed name outside the role list must stay visible.
				const options =
					nameValue && !choices.some((choice) => choice.value === nameValue)
						? [{ label: nameValue, value: nameValue }, ...choices]
						: choices;

				const togglePreparerSignOff = (checked: boolean) => {
					const signerName =
						nameValue || currentUser?.name || sigStatus.name || "";
					const nowIso = new Date().toISOString();
					const digitalPath = `__digitalSignatures.${sigStatus.roleKeys[0] ?? "preparer"}`;
					onChange(digitalPath, {
						userId: currentUser?.id ?? "draft-preparer",
						name: signerName,
						role: currentUser?.role ?? "preparer",
						signed: checked,
						signedAt: checked ? nowIso : undefined,
					});
					if (checked && slot.nameKey && !nameValue && signerName) {
						onChange(slot.nameKey, signerName);
					}
					if (checked && slot.dateKey && !getPath(data, slot.dateKey)) {
						onChange(slot.dateKey, nowIso.slice(0, 10));
					}
				};

				return (
					<div className="space-y-2 rounded-2xl border p-3" key={slot.role}>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-sm font-medium">{slot.role}</p>
							{sigStatus.signed ? (
								<Badge radius="full" variant="success">
									Digitally signed
								</Badge>
							) : sigStatus.returned ? (
								<Badge radius="full" variant="destructive">
									Returned
								</Badge>
							) : null}
						</div>
						{slot.nameKey ? (
							options.length > 0 ? (
								<FormSelect
									className="w-full"
									onValueChange={(value) => onChange(slot.nameKey!, value)}
									options={options}
									placeholder="Select name…"
									value={nameValue}
								/>
							) : (
								<Input
									aria-label={`${slot.role} name`}
									onChange={(event) =>
										onChange(slot.nameKey!, event.target.value)
									}
									placeholder="Printed name"
									value={nameValue}
								/>
							)
						) : null}
						{slot.secondaryNameKey ? (
							<Input
								aria-label={`${slot.secondaryLabel ?? slot.role} name`}
								onChange={(event) =>
									onChange(slot.secondaryNameKey!, event.target.value)
								}
								placeholder="Printed name"
								value={readSignatureName(getPath(data, slot.secondaryNameKey))}
							/>
						) : null}
						{slot.designationKey ? (
							<Input
								aria-label={`${slot.role} designation`}
								onChange={(event) =>
									onChange(slot.designationKey!, event.target.value)
								}
								placeholder="Designation"
								value={String(getPath(data, slot.designationKey) ?? "")}
							/>
						) : null}
						<div className="bg-background border-border flex items-start gap-2 rounded-xl border px-2.5 py-2 text-xs">
							<Checkbox
								aria-label={`${slot.role} digital sign-off`}
								checked={sigStatus.signed}
								className="mt-0.5"
								disabled={!sigStatus.isPreparer}
								onCheckedChange={(checked) =>
									sigStatus.isPreparer &&
									togglePreparerSignOff(checked === true)
								}
							/>
							<div className="min-w-0 space-y-0.5">
								{sigStatus.signed ? (
									<>
										<p className="text-success font-medium">
											Digitally signed by{" "}
											{sigStatus.name || nameValue || "Authenticated User"}
										</p>
										{signedStamp ? (
											<p className="text-muted-foreground">{signedStamp}</p>
										) : null}
									</>
								) : sigStatus.returned ? (
									<p className="text-warning font-medium">
										Returned for revision
										{sigStatus.returnedBy ? ` by ${sigStatus.returnedBy}` : ""}
									</p>
								) : sigStatus.isPreparer ? (
									<p className="text-foreground">
										Check to confirm preparer digital sign-off (auto-stamped on
										submit)
									</p>
								) : (
									<p className="text-muted-foreground">
										{`Awaiting ${sigStatus.expectedRole} review & digital sign-off`}
									</p>
								)}
							</div>
						</div>
						{slot.dateKey ? (
							<Input
								aria-label={`${slot.role} date`}
								onChange={(event) =>
									onChange(slot.dateKey!, event.target.value)
								}
								type="date"
								value={String(getPath(data, slot.dateKey) ?? "")}
							/>
						) : null}
					</div>
				);
			})}
		</div>
	);
}

const ERROR_INPUT_CLASS =
	"border-destructive ring-2 ring-destructive/20 bg-destructive/10 focus-visible:ring-destructive/20";

function EditorValue({
	value,
	spec,
	options,
	error,
	errorId,
	onChange,
}: {
	value: unknown;
	spec: Field | Column;
	options?: { value: string; label: string }[];
	error?: string;
	/** Id of the caller's error message; linked only while `error` is shown. */
	errorId?: string;
	onChange: (value: unknown) => void;
}) {
	// NOTE: aria-invalid/describedby sync with the shown error only — never on
	// load, so untouched required fields stay quiet until a save/submit attempt.
	const errorProps = {
		"aria-describedby": error ? errorId : undefined,
		"aria-invalid": error ? true : undefined,
	};
	if (spec.readOnly) {
		return renderValue(
			value,
			spec.format,
			spec.suffix,
			false,
			spec.key,
			spec.label,
		);
	}
	if (spec.format === "matrix")
		return <MatrixEditor onChange={onChange} value={value} />;
	if (spec.format === "json")
		return <JsonEditor onChange={onChange} value={value} />;
	if (!isEditablePrimitive(value))
		return renderValue(
			value,
			spec.format,
			spec.suffix,
			false,
			spec.key,
			spec.label,
		);

	const required = spec.required === true;

	if (Array.isArray(value)) {
		return (
			<Input
				{...errorProps}
				className={error ? ERROR_INPUT_CLASS : undefined}
				required={required}
				value={value.join(", ")}
				onChange={(event) =>
					onChange(
						event.target.value
							.split(",")
							.map((item) => item.trim())
							.filter(Boolean),
					)
				}
			/>
		);
	}

	if (spec.format === "yesNo" || typeof value === "boolean") {
		return (
			<Checkbox
				aria-invalid={error ? true : undefined}
				checked={value === true}
				required={required}
				onCheckedChange={(checked) => onChange(checked)}
			/>
		);
	}

	if (spec.options || options) {
		const choices =
			options ??
			(spec.options ?? []).map((value) => ({
				value,
				label: value,
			}));
		return (
			<FormSelect
				className={error ? `w-full ${ERROR_INPUT_CLASS}` : "w-full"}
				describedBy={errorId}
				invalid={Boolean(error)}
				// NOTE: a cleared select stores null — "" fails backend literal unions.
				onValueChange={(next) => onChange(next === "" ? null : next)}
				options={choices}
				placeholder="Select…"
				required={required}
				value={value == null ? "" : String(value)}
			/>
		);
	}

	if (spec.multiline) {
		return (
			<Textarea
				{...errorProps}
				className={error ? ERROR_INPUT_CLASS : undefined}
				required={required}
				value={value == null ? "" : String(value)}
				onChange={(event) => onChange(event.target.value)}
			/>
		);
	}

	const numberInput =
		spec.format === "percent" ||
		spec.format === "integer" ||
		spec.format === "decimal" ||
		typeof value === "number";
	return (
		<Input
			{...errorProps}
			className={error ? ERROR_INPUT_CLASS : undefined}
			required={required}
			type={spec.format === "date" ? "date" : numberInput ? "number" : "text"}
			value={value == null ? "" : String(value)}
			onChange={(event) =>
				onChange(
					numberInput
						? event.target.value === ""
							? undefined
							: Number(event.target.value)
						: event.target.value,
				)
			}
		/>
	);
}

function FieldEditor({
	data,
	field,
	fieldOptions,
	error,
	onChange,
}: {
	data: unknown;
	field: Field;
	fieldOptions?: FieldOptions;
	error?: string;
	onChange: (path: string, value: unknown) => void;
}) {
	const roleOptions = useAtomValue(roleUserOptionsAtom);
	const kind = fieldRoleKind(field.key);
	const current = getPath(data, field.key);
	// NOTE: a seeded/typed name outside the role list stays selectable.
	const roleChoices = kind
		? [
				...(current != null &&
				current !== "" &&
				!(roleOptions[kind] ?? []).some(
					(option) => option.value === String(current),
				)
					? [{ value: String(current), label: String(current) }]
					: []),
				...(roleOptions[kind] ?? []),
			]
		: undefined;
	const errorId = `error-${field.key.replaceAll(".", "-")}`;
	return (
		<div
			className={`flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:gap-6 ${
				error ? "bg-destructive/10 rounded-xl px-2" : ""
			}`}
			data-error-key={field.key}
		>
			<label className="text-foreground w-full shrink-0 pt-1 text-sm font-medium sm:w-52">
				<span className="inline-flex items-center gap-1">
					{field.label}
					{field.required ? <RequiredMark /> : null}
				</span>
			</label>
			<div className="min-w-0 flex-1 space-y-1 text-sm">
				<EditorValue
					error={error}
					errorId={errorId}
					onChange={(next) => onChange(field.key, next)}
					options={
						roleChoices?.length ? roleChoices : fieldOptions?.[field.key]
					}
					spec={field}
					value={getPath(data, field.key)}
				/>
				{error ? (
					<p className="text-destructive text-xs font-medium" id={errorId}>
						{error}
					</p>
				) : null}
			</div>
		</div>
	);
}

export function blankRow(
	spec: TableSpec,
	sample?: Record<string, unknown>,
): Record<string, unknown> {
	// NOTE: numeric cells default undefined, not 0 — a synthetic 0 makes an
	// untouched row look filled (validator activity + trailing-trim both care).
	return {
		...(spec.groupBy && spec.groupValue
			? { [spec.groupBy]: spec.groupValue }
			: {}),
		...Object.fromEntries(
			spec.columns
				.filter((column) => !column.readOnly)
				.map((column) => [
					column.key,
					column.format === "yesNo"
						? false
						: column.key === "maxScore"
							? 10
							: column.format === "matrix" || column.format === "json"
								? column.format === "matrix"
									? []
									: {}
								: column.format === "percent" ||
									  column.format === "integer" ||
									  column.format === "decimal" ||
									  column.key.endsWith("Pct") ||
									  typeof sample?.[column.key] === "number"
									? undefined
									: "",
				]),
		),
	};
}

function RecordEditor({
	data,
	spec,
	onChange,
}: {
	data: unknown;
	spec: TableSpec;
	onChange: (path: string, value: unknown) => void;
}) {
	const path = spec.path;
	if (!path) return <DataTable data={data} spec={spec} />;
	const entries = Object.entries(data as Record<string, unknown>).filter(
		([, item]) => item !== null && item !== undefined,
	);
	if (entries.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				{spec.emptyText ?? "No entries filed"}
			</p>
		);
	}

	return (
		<div className="overflow-x-auto rounded-2xl border">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						{spec.columns.map((column) => (
							<th className="px-3 py-2 font-medium" key={column.key}>
								{column.label}
								{column.source ? (
									<span className="block text-xs font-normal">
										{column.source}
									</span>
								) : null}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{entries.map(([key, item]) => (
						<tr className="border-b last:border-0" key={key}>
							{spec.columns.map((column) => (
								<td className="px-3 py-2 align-top" key={column.key}>
									{column.key === "key" ? (
										humanizeKey(key)
									) : (
										<EditorValue
											onChange={(next) => onChange(`${path}.${key}`, next)}
											spec={column}
											value={columnValue({ [column.key]: item }, column)}
										/>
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

function isLockedRow(row: Record<string, unknown>, spec: TableSpec) {
	return spec.readOnlyWhenTrue ? row[spec.readOnlyWhenTrue] === true : false;
}

function recomputeRowMetrics(
	row: Record<string, unknown>,
	columns: Column[],
): Record<string, unknown> {
	const next = { ...row };
	const keys = new Set(columns.map((c) => c.key));
	const toNum = (v: unknown) =>
		typeof v === "number" && Number.isFinite(v) ? v : null;

	// 1. Relevance / Attainment count pairs (e.g. PAC validation & summaries)
	const r45 = toNum(next.relevanceRating45Count);
	const rN = toNum(next.relevanceRatedCount);
	if (r45 !== null && rN !== null && rN > 0 && keys.has("relevancePct")) {
		next.relevancePct = Math.round((r45 / rN) * 10000) / 100;
	}
	const a45 = toNum(next.attainmentRating45Count);
	const aN = toNum(next.attainmentRatedCount);
	if (a45 !== null && aN !== null && aN > 0 && keys.has("attainmentPct")) {
		next.attainmentPct = Math.round((a45 / aN) * 10000) / 100;
	}

	// 2. Likert count columns (rating5Count..rating1Count or count5..count1)
	const prefix = keys.has("rating5Count")
		? "ratingCount"
		: keys.has("count5")
			? "count"
			: null;
	if (prefix) {
		const c5 =
			toNum(next[prefix === "ratingCount" ? "rating5Count" : "count5"]) ?? 0;
		const c4 =
			toNum(next[prefix === "ratingCount" ? "rating4Count" : "count4"]) ?? 0;
		const c3 =
			toNum(next[prefix === "ratingCount" ? "rating3Count" : "count3"]) ?? 0;
		const c2 =
			toNum(next[prefix === "ratingCount" ? "rating2Count" : "count2"]) ?? 0;
		const c1 =
			toNum(next[prefix === "ratingCount" ? "rating1Count" : "count1"]) ?? 0;
		const n = c5 + c4 + c3 + c2 + c1;
		const totalKey = ["totalResponses", "totalN", "validN", "n", "total"].find(
			(k) => keys.has(k),
		);
		if (totalKey) next[totalKey] = n;
		if (n > 0) {
			const pctAgree = Math.round(((c5 + c4) / n) * 10000) / 100;
			const pctDisagree = Math.round(((c2 + c1) / n) * 10000) / 100;
			const mean =
				Math.round(((5 * c5 + 4 * c4 + 3 * c3 + 2 * c2 + c1) / n) * 100) / 100;

			for (const k of [
				"percentAgree",
				"pctAgree",
				"pctAgreeStronglyAgree",
				"pctSatisfactory",
				"pctSufficient",
			]) {
				if (keys.has(k)) next[k] = pctAgree;
			}
			for (const k of ["percentDisagree", "pctDisagree", "pctInsufficient"]) {
				if (keys.has(k)) next[k] = pctDisagree;
			}
			for (const k of ["meanRating", "mean", "weightedMean", "avgRating"]) {
				if (keys.has(k)) next[k] = mean;
			}
		}
	}

	return next;
}

function EditorTableBody({
	entries,
	spec,
	errors,
	onChange,
	rows,
	fieldOptions,
}: {
	entries: TableRowEntry[];
	spec: TableSpec;
	errors?: Record<string, string>;
	onChange: (path: string, value: unknown) => void;
	rows: Record<string, unknown>[];
	fieldOptions?: FieldOptions;
}) {
	const path = spec.path;
	if (!path) return null;
	// NOTE: only addable tables trim — a fixed editable table's blank rows are fillable slots.
	// NOTE: trailing blanks hide here; the payload drops them only when an edit writes rows back.
	const trimmedEntries =
		spec.addable === true
			? trimTrailingBlankTableRows(entries, spec.columns, spec)
			: entries;
	const minimumRequested = tableRowMinimum(spec);
	const minimum = spec.addable
		? spec.maxRows === undefined
			? minimumRequested
			: Math.min(minimumRequested, spec.maxRows)
		: 0;
	const groupKey =
		spec.groupValue ??
		(spec.groupBy ? String(entries[0]?.row[spec.groupBy] ?? "") : undefined);
	const templateRow = (): Record<string, unknown> => ({
		...blankRow(spec, rows[0]),
		...(spec.groupBy && groupKey !== undefined
			? { [spec.groupBy]: groupKey }
			: {}),
	});
	// NOTE: display-only hide — write-back below still uses full `rows` by index.
	const visibleEntries = spec.hideWhenAllBlank?.length
		? trimmedEntries.filter(
				({ row }) => !isBlankTableRow(row, spec.columns, spec),
			)
		: trimmedEntries;
	const displayEntries: TableRowEntry[] = [
		...visibleEntries,
		...Array.from(
			{ length: Math.max(0, minimum - visibleEntries.length) },
			(_, index) => ({ row: templateRow(), index: rows.length + index }),
		),
	];
	if (!displayEntries.length) {
		return (
			<p className="text-muted-foreground text-sm">
				{spec.emptyText ?? "No entries filed"}
			</p>
		);
	}
	const showRemove =
		spec.removable === true &&
		trimmedEntries.some(({ row }) => !isLockedRow(row, spec));

	return (
		<div className="overflow-x-auto rounded-2xl border">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						{spec.columns.map((column) => (
							<th
								className="text-muted-foreground px-3 py-2.5 pr-4 text-xs font-semibold tracking-wide whitespace-nowrap uppercase"
								key={column.key}
								title={column.tooltip}
							>
								<span className="inline-flex items-center gap-1">
									<span>{column.label}</span>
									{!column.readOnly &&
									(column.required || isRequiredSelectionColumn(column)) ? (
										<RequiredMark />
									) : null}
									{column.tooltip ? (
										<span
											aria-label={column.tooltip}
											className="text-muted-foreground cursor-help"
											title={column.tooltip}
										>
											<HelpCircleIcon className="size-3.5" />
										</span>
									) : null}
								</span>
							</th>
						))}
						{showRemove ? <th className="px-3 py-2" /> : null}
					</tr>
				</thead>
				<tbody>
					{displayEntries.map(({ row, index }) => {
						const locked = isLockedRow(row, spec);
						return (
							<tr className="border-b last:border-0" key={index}>
								{spec.columns.map((column) => {
									const cellPath = `${path}.${index}.${column.key}`;
									const cellError = errors?.[cellPath];
									const cellErrorId = `error-${cellPath.replaceAll(".", "-")}`;
									return (
										<td
											className={`${
												column.readOnly && !column.multiline
													? "min-w-20"
													: "min-w-28"
											} px-2.5 py-1.5 pr-3 align-middle ${
												cellError ? "bg-destructive/10" : ""
											}`}
											data-error-key={cellPath}
											key={column.key}
										>
											<EditorValue
												error={cellError}
												errorId={cellErrorId}
												options={fieldOptions?.[column.key]}
												onChange={(next) => {
													const targetKey = column.valueKey ?? column.key;
													const nextVal =
														column.checkedValue === undefined
															? next
															: next
																? column.checkedValue
																: undefined;
													const updatedRow = recomputeRowMetrics(
														{ ...row, [targetKey]: nextVal },
														spec.columns,
													);
													// NOTE: typing in a padded row materializes it, plus any pads before it.
													const nextRows = [...rows];
													if (index < nextRows.length) {
														nextRows[index] = updatedRow;
													} else {
														while (nextRows.length < index)
															nextRows.push(templateRow());
														nextRows.push(updatedRow);
													}
													onChange(path, nextRows);
												}}
												spec={{
													...column,
													readOnly: column.readOnly || locked,
													required:
														column.required ||
														isRequiredSelectionColumn(column),
												}}
												value={columnValue(row, column)}
											/>
											{cellError ? (
												<p
													className="text-destructive mt-1 text-xs font-medium"
													id={cellErrorId}
												>
													{cellError}
												</p>
											) : null}
										</td>
									);
								})}
								{showRemove ? (
									<td className="px-3 py-2">
										{!locked && index < rows.length ? (
											<Button
												aria-label="Remove row"
												type="button"
												variant="ghost"
												onClick={() =>
													onChange(
														path,
														rows.filter((_, rowIndex) => rowIndex !== index),
													)
												}
											>
												<Trash2Icon className="size-4" />
											</Button>
										) : null}
									</td>
								) : null}
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

function EditorTable({
	data,
	spec,
	errors,
	onChange,
	fieldOptions,
}: {
	data: unknown;
	spec: TableSpec;
	errors?: Record<string, string>;
	onChange: (path: string, value: unknown) => void;
	fieldOptions?: FieldOptions;
}) {
	const path = spec.path;
	if (!path) return <DataTable data={data} spec={spec} />;
	const stored = getPath(data, path);
	// NOTE: static rows seed first entry when a module has not materialized them;
	// addable tables pad to the minimum rows in the editor body below.
	const rawValue = stored === undefined ? (spec.staticRows ?? stored) : stored;
	const value =
		rawValue === undefined && spec.editable === true && spec.addable === true
			? []
			: rawValue;
	if (
		spec.editable !== true ||
		(!Array.isArray(value) && typeof value !== "object")
	) {
		return <DataTable data={data} spec={spec} />;
	}
	if (!Array.isArray(value)) {
		return <RecordEditor data={value} onChange={onChange} spec={spec} />;
	}

	const entries = tableRowEntries(value);
	// NOTE: addable writes go through the trimmed prefix, so the first edit drops trailing blanks.
	const rows = (
		spec.addable === true
			? trimTrailingBlankTableRows(entries, spec.columns, spec)
			: entries
	).map(({ row }) => row);
	const groups = groupTableRows(value, spec);
	const visibleGroups =
		groups.length > 0
			? groups
			: [{ label: "", entries: [] as TableRowEntry[] }];
	const showTable = rows.length > 0 || spec.addable === true;
	const tableError = errors?.[path];

	return (
		<div
			className={`space-y-2 ${
				tableError
					? "border-destructive bg-destructive/10 ring-destructive/20 rounded-2xl border p-3 ring-2"
					: ""
			}`}
			data-error-key={path}
		>
			{spec.title ? (
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					{spec.title}
				</p>
			) : null}
			{!showTable ? (
				<p className="text-muted-foreground text-sm">
					{spec.emptyText ?? "No entries filed"}
				</p>
			) : (
				visibleGroups.map((group) => (
					<div className="space-y-1.5" key={group.label}>
						{spec.groupBy && group.label ? (
							<h5 className="text-sm font-medium">{group.label}</h5>
						) : null}
						<EditorTableBody
							entries={group.entries}
							errors={errors}
							fieldOptions={fieldOptions}
							onChange={onChange}
							rows={rows}
							spec={spec}
						/>
					</div>
				))
			)}
			{tableError ? (
				<p className="text-destructive text-xs font-medium">{tableError}</p>
			) : null}
			{spec.addable ? (
				<Button
					disabled={spec.maxRows !== undefined && rows.length >= spec.maxRows}
					type="button"
					variant="outline"
					onClick={() => onChange(path, [...rows, blankRow(spec, rows[0])])}
				>
					<PlusIcon className="size-4" /> {spec.addLabel ?? "Add row"}
				</Button>
			) : null}
		</div>
	);
}

function ChecklistEditor({
	data,
	items,
	onChange,
}: {
	data: unknown;
	items: ChecklistItem[];
	onChange: (path: string, value: unknown) => void;
}) {
	if (!items.length) return null;
	return (
		<ul className="space-y-1.5">
			{items.map((item) => (
				<li className="flex items-start gap-2 text-sm" key={item.key}>
					<Checkbox
						checked={getPath(data, item.key) === true}
						onCheckedChange={(checked) => onChange(item.key, checked === true)}
					/>
					<span>{item.label}</span>
				</li>
			))}
		</ul>
	);
}

function EditorBlocks({
	data,
	blocks,
	fieldOptions,
	errors,
	onChange,
}: {
	data: unknown;
	blocks: LayoutBlock[];
	fieldOptions?: FieldOptions;
	errors?: Record<string, string>;
	onChange: (path: string, value: unknown) => void;
}) {
	return (
		<>
			{blocks.map((block, index) => {
				if (block.type === "fields") {
					if (!block.fields.length) return null;
					const useSummaryGrid =
						block.fields.length >= 2 &&
						block.fields.every(
							(field) =>
								field.readOnly &&
								!field.multiline &&
								field.format !== "matrix" &&
								field.format !== "json",
						);
					if (useSummaryGrid) {
						return (
							<dl
								className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3"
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
											)}
										</dd>
									</div>
								))}
							</dl>
						);
					}
					return (
						<dl key={`fields-${index}`}>
							{block.fields.map((field) => (
								<FieldEditor
									data={data}
									error={errors?.[field.key]}
									field={field}
									fieldOptions={fieldOptions}
									key={field.key}
									onChange={onChange}
								/>
							))}
						</dl>
					);
				}
				if (block.type === "table") {
					return (
						<EditorTable
							data={data}
							errors={errors}
							fieldOptions={fieldOptions}
							key={block.table.path ?? block.table.title ?? index}
							onChange={onChange}
							spec={block.table}
						/>
					);
				}
				if (block.type === "checklist") {
					return (
						<ChecklistEditor
							data={data}
							items={block.items}
							key={`checklist-${index}`}
							onChange={onChange}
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

function isReferenceGuideSection(section: Section): boolean {
	if (
		section.signatures?.length ||
		section.fields?.length ||
		section.checklist?.length
	) {
		return false;
	}
	const blocks = layoutSectionBlocks(section);
	if (blocks.length === 0) return false;
	const hasStaticTable = blocks.some(
		(block) =>
			block.type === "table" && Boolean(block.table.staticRows?.length),
	);
	if (!hasStaticTable) return false;
	return blocks.every(
		(block) =>
			block.type === "note" ||
			(block.type === "table" && Boolean(block.table.staticRows?.length)),
	);
}

function sectionContainsPath(section: Section | null, path: string): boolean {
	if (!section || !path) return false;
	if (section.fields?.some((f) => f.key === path)) return true;
	if (section.checklist?.some((c) => c.key === path)) return true;
	for (const table of section.tables ?? []) {
		if (
			table.path &&
			(path === table.path || path.startsWith(`${table.path}.`))
		) {
			return true;
		}
	}
	for (const block of section.blocks ?? []) {
		if (block.type === "fields" && block.fields.some((f) => f.key === path)) {
			return true;
		}
		if (block.type === "checklist" && block.items.some((c) => c.key === path)) {
			return true;
		}
		if (
			block.type === "table" &&
			block.table.path &&
			(path === block.table.path || path.startsWith(`${block.table.path}.`))
		) {
			return true;
		}
	}
	return false;
}

/** Editable counterpart of `FormLayoutView`, rendered as a corporate multi-step wizard. */
export function FormLayoutEditor({
	data,
	layout,
	editable,
	fieldOptions,
	errors,
	validationSummary,
	errorTriggerCount = 0,
	onChange,
	includeReviewStep = false,
	reviewStepContent,
	wizardFooter,
	hideWizardStepper = false,
}: {
	data: unknown;
	layout: FormLayout;
	editable: boolean;
	fieldOptions?: FieldOptions;
	errors?: Record<string, string>;
	validationSummary?: FormValidationSummaryItem[];
	errorTriggerCount?: number;
	onChange: (data: unknown) => void;
	/** Appends a final "Review & Submit" step with read-only summary + workflow actions. */
	includeReviewStep?: boolean;
	/** Optional workflow/signature panel rendered inside the final Review & Submit step. */
	reviewStepContent?: ReactNode;
	/** Optional footer action buttons (Save, Export PDF, Re-generate) shown on the final step. */
	wizardFooter?: ReactNode;
	/** Hides internal multi-step wizard chrome when already embedded in a linear workflow step. */
	hideWizardStepper?: boolean;
}) {
	const [activeStep, setActiveStep] = useState(0);
	const [guideOpen, setGuideOpen] = useState(false);
	const [previewOpen, setPreviewOpen] = useState(false);
	const rootRef = useRef<HTMLElement | null>(null);

	const guideSections = editable
		? layout.sections.filter(isReferenceGuideSection)
		: [];
	const mainSections = editable
		? layout.sections.filter((section) => !isReferenceGuideSection(section))
		: layout.sections;

	const wizardSteps = [
		...mainSections.map((section, index) => ({
			id: `section-${index}`,
			title: section.title || `Step ${index + 1}`,
			section,
			isReview: false as const,
		})),
		...(includeReviewStep || reviewStepContent
			? [
					{
						id: "review-submit",
						title: "Review & Submit",
						section: null,
						isReview: true as const,
					},
				]
			: []),
	];

	const inKiosk = useContext(InsideKioskContext);
	const totalSteps = wizardSteps.length;
	const clampedStep = Math.min(activeStep, Math.max(0, totalSteps - 1));
	const currentStep = wizardSteps[clampedStep];
	const useWizard = !hideWizardStepper && !inKiosk && totalSteps > 1;

	const focusErrorPath = (targetPath: string) => {
		if (useWizard && targetPath && targetPath !== "__form__") {
			const idx = wizardSteps.findIndex((step) =>
				sectionContainsPath(step.section, targetPath),
			);
			if (idx >= 0) setActiveStep(idx);
		}
		window.setTimeout(() => {
			const container = rootRef.current;
			if (!container) return;
			const target =
				targetPath && targetPath !== "__form__"
					? container.querySelector<HTMLElement>(
							`[data-error-key="${targetPath}"]`,
						)
					: container;
			target?.scrollIntoView({ behavior: "smooth", block: "center" });
			// NOTE: focus the flagged control itself, not just its container — the
			// invalid input should be where the cursor lands.
			if (targetPath && targetPath !== "__form__") {
				target
					?.querySelector<HTMLElement>(
						'input, textarea, select, button, [data-slot="select-trigger"]',
					)
					?.focus({ preventScroll: true });
			}
		}, 60);
	};

	useEffect(() => {
		if (errorTriggerCount <= 0) return;
		const firstPath =
			validationSummary?.[0]?.path ?? Object.keys(errors ?? {})[0];
		if (!firstPath) return;
		focusErrorPath(firstPath);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [errorTriggerCount]);

	if (!editable) {
		return <FormLayoutView data={data} layout={layout} strict />;
	}

	const update = (path: string, value: unknown) =>
		onChange(setPath(data, path, value));

	const renderStepBody = (
		step: (typeof wizardSteps)[number],
		stepIndex: number,
	) => {
		if (step.isReview) {
			return (
				<div className="space-y-4">
					<div className="space-y-1">
						<h4 className="text-foreground text-base font-semibold">
							Review &amp; Submit
						</h4>
						<p className="text-muted-foreground text-xs">
							Verify your entries and submit when ready. Expand the official
							document preview only if you want to inspect the printable layout.
						</p>
					</div>
					{reviewStepContent}
					<div>
						<button
							className="hover:bg-background text-foreground flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
							onClick={() => setPreviewOpen((prev) => !prev)}
							type="button"
						>
							<span className="inline-flex items-center gap-2">
								<FileTextIcon className="text-muted-foreground size-4" />
								Preview Official Form Document
							</span>
							<ChevronDownIcon
								className={`text-muted-foreground size-4 transition-transform duration-150 ${
									previewOpen ? "rotate-180" : ""
								}`}
							/>
						</button>
						{previewOpen ? (
							<div className="border-border bg-card border-t p-4">
								<FormLayoutView data={data} layout={layout} strict />
							</div>
						) : null}
					</div>
				</div>
			);
		}
		const section = step.section;
		return (
			<div className="space-y-4" key={`${section.title}-${stepIndex}`}>
				<LayoutSectionHeading section={section} />
				<EditorBlocks
					blocks={layoutSectionBlocks(section)}
					data={data}
					errors={errors}
					fieldOptions={fieldOptions}
					onChange={update}
				/>
				{section.signatures?.length ? (
					<SignatureEditor
						data={data}
						onChange={update}
						signatures={section.signatures}
					/>
				) : null}
			</div>
		);
	};

	return (
		<section className="bg-card space-y-6 p-6 shadow-xs" ref={rootRef}>
			{layout.purpose ? (
				<p className="text-muted-foreground text-sm">{layout.purpose}</p>
			) : null}

			{guideSections.length > 0 ? (
				<div className="bg-background border-border rounded-2xl border">
					<button
						className="hover:bg-background text-foreground flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium"
						onClick={() => setGuideOpen((prev) => !prev)}
						type="button"
					>
						<span className="inline-flex items-center gap-2">
							<BookOpenIcon className="text-muted-foreground size-4" />
							View Manual Guide &amp; Formulas ({guideSections.length})
						</span>
						<ChevronDownIcon
							className={`text-muted-foreground size-4 transition-transform duration-150 ${
								guideOpen ? "rotate-180" : ""
							}`}
						/>
					</button>
					{guideOpen ? (
						<div className="border-border bg-card border-t p-4">
							<FormLayoutView
								data={{}}
								layout={{
									...layout,
									title: "",
									purpose: undefined,
									sections: guideSections,
								}}
								strict
							/>
						</div>
					) : null}
				</div>
			) : null}

			{validationSummary && validationSummary.length > 0 ? (
				<div
					className="border-destructive bg-destructive/10 text-destructive rounded-2xl border p-4 text-sm"
					role="alert"
				>
					<div className="flex items-start gap-2">
						<AlertCircleIcon className="text-destructive mt-0.5 size-4 shrink-0" />
						<div className="space-y-1.5">
							<p className="font-semibold">
								Please review {validationSummary.length} highlighted field
								{validationSummary.length === 1 ? "" : "s"} before continuing:
							</p>
							<ul className="list-inside list-disc space-y-1 text-xs">
								{validationSummary.map((item, idx) => (
									<li key={`${item.path}-${idx}`}>
										<button
											className="decoration-destructive hover:text-destructive text-left underline underline-offset-2"
											onClick={() => focusErrorPath(item.path)}
											type="button"
										>
											<span className="font-medium">{item.section}</span> →{" "}
											{item.label}: {item.message}
										</button>
									</li>
								))}
							</ul>
						</div>
					</div>
				</div>
			) : null}

			{useWizard ? (
				<nav aria-label="Form steps" className="border-border border-b pb-4">
					<ol className="flex flex-wrap items-center gap-2">
						{wizardSteps.map((step, index) => {
							const isCurrent = index === clampedStep;
							const isDone = index < clampedStep;
							return (
								<li className="flex items-center gap-2" key={step.id}>
									<button
										type="button"
										onClick={() => setActiveStep(index)}
										className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium transition-colors ${
											isCurrent
												? "border-primary bg-primary text-primary-foreground shadow-xs"
												: isDone
													? "border-success/30 bg-success/10 text-success hover:bg-success/20"
													: "bg-background hover:bg-background border-border text-muted-foreground"
										}`}
									>
										<span
											className={`inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold ${
												isCurrent
													? "bg-primary-foreground/20 text-primary-foreground"
													: isDone
														? "bg-success text-success-foreground"
														: "bg-background text-foreground"
											}`}
										>
											{isDone ? <CheckIcon className="size-3" /> : index + 1}
										</span>
										<span className="max-w-44 truncate">{step.title}</span>
									</button>
									{index < wizardSteps.length - 1 ? (
										<span
											aria-hidden="true"
											className="bg-background hidden h-px w-4 sm:inline-block"
										/>
									) : null}
								</li>
							);
						})}
					</ol>
				</nav>
			) : null}

			{useWizard ? (
				currentStep ? (
					renderStepBody(currentStep, clampedStep)
				) : null
			) : (
				<div className="space-y-8">
					{wizardSteps.map((step, index) => renderStepBody(step, index))}
				</div>
			)}

			{useWizard || wizardFooter ? (
				<div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4">
					{useWizard ? (
						<Button
							type="button"
							variant="outline"
							disabled={clampedStep === 0}
							onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
						>
							<ChevronLeftIcon className="size-4" />
							Previous
						</Button>
					) : (
						<div />
					)}

					<div className="flex flex-wrap items-center gap-3">
						{useWizard ? (
							<span className="text-muted-foreground text-xs font-medium">
								Step {clampedStep + 1} of {totalSteps}
							</span>
						) : null}
						{useWizard && clampedStep < totalSteps - 1 ? (
							<Button
								type="button"
								onClick={() =>
									setActiveStep((prev) => Math.min(totalSteps - 1, prev + 1))
								}
							>
								Next
								<ChevronRightIcon className="size-4" />
							</Button>
						) : (
							wizardFooter
						)}
					</div>
				</div>
			) : null}
		</section>
	);
}
