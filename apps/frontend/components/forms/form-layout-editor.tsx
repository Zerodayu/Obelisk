"use client";

import { useAtomValue } from "jotai";
import {
	CheckIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	PlusIcon,
	Trash2Icon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import {
	humanizeKey,
	SubmissionValue,
} from "@/components/submissions/submission-value";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
	ChecklistItem,
	Column,
	Field,
	FormLayout,
	LayoutBlock,
	SignatureSlot,
	TableSpec,
} from "@/lib/forms/layouts";
import { unconsumedFormData } from "@/lib/forms/layouts/unconsumed";
import { fieldRoleKind, roleUserOptionsFor } from "@/lib/forms/role-users";
import { roleUserOptionsAtom } from "@/lib/store/atoms/role-users";

import {
	columnValue,
	DataTable,
	FormLayoutView,
	getPath,
	groupTableRows,
	INTERNAL_KEYS,
	LayoutSectionHeading,
	layoutSectionBlocks,
	renderValue,
	tableRowEntries,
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
				<div className="overflow-x-auto rounded-lg border">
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
											size="sm"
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
				size="sm"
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
	if (!signatures.length) return null;
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			{signatures.map((slot) => {
				// NOTE: combined roles get grouped, labeled options in one dropdown.
				const choices = roleUserOptionsFor(slot.role, roleOptions);
				const nameValue = slot.nameKey
					? String(getPath(data, slot.nameKey) ?? "")
					: "";
				// NOTE: a seeded/typed name outside the role list must stay visible.
				const options =
					nameValue && !choices.some((choice) => choice.value === nameValue)
						? [{ label: nameValue, value: nameValue }, ...choices]
						: choices;
				return (
					<div className="space-y-2 rounded-lg border p-3" key={slot.role}>
						<p className="text-sm font-medium">{slot.role}</p>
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
								value={String(getPath(data, slot.secondaryNameKey) ?? "")}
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
						<p className="text-muted-foreground text-sm">
							Signature: ________________
						</p>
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

function EditorValue({
	value,
	spec,
	options,
	onChange,
}: {
	value: unknown;
	spec: Field | Column;
	options?: { value: string; label: string }[];
	onChange: (value: unknown) => void;
}) {
	if (spec.readOnly) return renderValue(value, spec.format, spec.suffix);
	if (spec.format === "matrix")
		return <MatrixEditor onChange={onChange} value={value} />;
	if (spec.format === "json")
		return <JsonEditor onChange={onChange} value={value} />;
	if (!isEditablePrimitive(value))
		return renderValue(value, spec.format, spec.suffix);

	if (Array.isArray(value)) {
		return (
			<Input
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
				checked={value === true}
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
				className="w-full"
				onValueChange={onChange}
				options={choices}
				placeholder="Select…"
				value={value == null ? "" : String(value)}
			/>
		);
	}

	if (spec.multiline) {
		return (
			<Textarea
				value={value == null ? "" : String(value)}
				onChange={(event) => onChange(event.target.value)}
			/>
		);
	}

	const numberInput = spec.format === "percent" || typeof value === "number";
	return (
		<Input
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
	onChange,
}: {
	data: unknown;
	field: Field;
	fieldOptions?: FieldOptions;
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
	return (
		<div className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:gap-6">
			<label className="w-full shrink-0 pt-1 text-sm font-medium text-slate-700 sm:w-52">
				{field.label}
			</label>
			<div className="min-w-0 flex-1 text-sm">
				<EditorValue
					onChange={(next) => onChange(field.key, next)}
					options={
						roleChoices?.length ? roleChoices : fieldOptions?.[field.key]
					}
					spec={field}
					value={getPath(data, field.key)}
				/>
			</div>
		</div>
	);
}

function blankRow(
	spec: TableSpec,
	sample?: Record<string, unknown>,
): Record<string, unknown> {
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
									  column.key.endsWith("Pct") ||
									  typeof sample?.[column.key] === "number"
									? 0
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
		<div className="overflow-x-auto rounded-lg border">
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

function EditorTableBody({
	entries,
	spec,
	onChange,
	rows,
}: {
	entries: TableRowEntry[];
	spec: TableSpec;
	onChange: (path: string, value: unknown) => void;
	rows: Record<string, unknown>[];
}) {
	const path = spec.path;
	if (!path) return null;
	const showRemove =
		spec.removable === true &&
		entries.some(({ row }) => !isLockedRow(row, spec));

	return (
		<div className="overflow-x-auto rounded-lg border">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						{spec.columns.map((column) => (
							<th
								className="px-3 py-2.5 pr-4 text-xs font-semibold tracking-wide whitespace-nowrap text-slate-600 uppercase"
								key={column.key}
							>
								{column.label}
							</th>
						))}
						{showRemove ? <th className="px-3 py-2" /> : null}
					</tr>
				</thead>
				<tbody>
					{entries.map(({ row, index }) => {
						const locked = isLockedRow(row, spec);
						return (
							<tr className="border-b last:border-0" key={index}>
								{spec.columns.map((column) => (
									<td
										className="min-w-32 px-3 py-2 pr-4 align-top"
										key={column.key}
									>
										<EditorValue
											onChange={(next) =>
												onChange(
													`${path}.${index}.${column.valueKey ?? column.key}`,
													column.checkedValue === undefined
														? next
														: next
															? column.checkedValue
															: undefined,
												)
											}
											spec={{ ...column, readOnly: column.readOnly || locked }}
											value={columnValue(row, column)}
										/>
									</td>
								))}
								{showRemove ? (
									<td className="px-3 py-2">
										{!locked ? (
											<Button
												aria-label="Remove row"
												size="sm"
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
	onChange,
}: {
	data: unknown;
	spec: TableSpec;
	onChange: (path: string, value: unknown) => void;
}) {
	const path = spec.path;
	if (!path) return <DataTable data={data} spec={spec} />;
	const stored = getPath(data, path);
	// NOTE: static rows seed first entry when a module has not materialized them.
	const value = stored === undefined ? (spec.staticRows ?? stored) : stored;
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
	const rows = entries.map(({ row }) => row);
	const groups = groupTableRows(value, spec);

	return (
		<div className="space-y-2">
			{spec.title ? (
				<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					{spec.title}
				</p>
			) : null}
			{entries.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					{spec.emptyText ?? "No entries filed"}
				</p>
			) : (
				groups.map((group) => (
					<div className="space-y-1.5" key={group.label}>
						{spec.groupBy ? (
							<h5 className="text-sm font-medium">{group.label}</h5>
						) : null}
						{group.entries.length > 0 ? (
							<EditorTableBody
								entries={group.entries}
								onChange={onChange}
								rows={rows}
								spec={spec}
							/>
						) : null}
					</div>
				))
			)}
			{spec.addable ? (
				<Button
					disabled={spec.maxRows !== undefined && rows.length >= spec.maxRows}
					size="sm"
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
	onChange,
}: {
	data: unknown;
	blocks: LayoutBlock[];
	fieldOptions?: FieldOptions;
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
								className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3"
								key={`fields-${index}`}
							>
								{block.fields.map((field) => (
									<div className="space-y-0.5" key={field.key}>
										<dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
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
						<dl
							className="divide-y divide-slate-200/80"
							key={`fields-${index}`}
						>
							{block.fields.map((field) => (
								<FieldEditor
									data={data}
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

/** Editable counterpart of `FormLayoutView`, rendered as a corporate multi-step wizard. */
export function FormLayoutEditor({
	data,
	layout,
	editable,
	fieldOptions,
	onChange,
	includeReviewStep = false,
	reviewStepContent,
	wizardFooter,
}: {
	data: unknown;
	layout: FormLayout;
	editable: boolean;
	fieldOptions?: FieldOptions;
	onChange: (data: unknown) => void;
	/** Appends a final "Review & Submit" step with read-only summary + workflow actions. */
	includeReviewStep?: boolean;
	/** Optional workflow/signature panel rendered inside the final Review & Submit step. */
	reviewStepContent?: ReactNode;
	/** Optional footer action buttons (Save, Export PDF, Re-generate) shown on the final step. */
	wizardFooter?: ReactNode;
}) {
	const [activeStep, setActiveStep] = useState(0);

	const wizardSteps = [
		...layout.sections.map((section, index) => ({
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

	const totalSteps = wizardSteps.length;
	const clampedStep = Math.min(activeStep, Math.max(0, totalSteps - 1));
	const currentStep = wizardSteps[clampedStep];
	const useWizard = totalSteps > 1;

	if (!editable && !useWizard) {
		return <FormLayoutView data={data} layout={layout} />;
	}

	const extra = Object.entries(unconsumedFormData(data, layout) ?? {}).filter(
		([key]) => !INTERNAL_KEYS.has(key),
	);
	const update = (path: string, value: unknown) =>
		onChange(setPath(data, path, value));

	const renderStepBody = (
		step: (typeof wizardSteps)[number],
		stepIndex: number,
	) => {
		if (step.isReview) {
			return (
				<div className="space-y-5">
					<div className="space-y-1">
						<h4 className="text-foreground text-base font-semibold">
							Review &amp; Submit
						</h4>
						<p className="text-muted-foreground text-xs">
							Verify all computed values, reflections, and approval details
							before saving or submitting.
						</p>
					</div>
					{reviewStepContent}
					<FormLayoutView data={data} layout={layout} />
				</div>
			);
		}
		const section = step.section;
		if (!editable) {
			return (
				<div className="space-y-4">
					<LayoutSectionHeading section={section} />
					<FormLayoutView
						data={data}
						layout={{
							...layout,
							title: "",
							purpose: undefined,
							sections: [section],
						}}
					/>
				</div>
			);
		}
		return (
			<div className="space-y-4" key={`${section.title}-${stepIndex}`}>
				<LayoutSectionHeading section={section} />
				<EditorBlocks
					blocks={layoutSectionBlocks(section)}
					data={data}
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
		<section className="bg-card space-y-6 rounded-xl border border-slate-200 p-6 shadow-xs">
			{layout.purpose ? (
				<p className="text-muted-foreground text-sm">{layout.purpose}</p>
			) : null}

			{useWizard ? (
				<nav aria-label="Form steps" className="border-b border-slate-200 pb-4">
					<ol className="flex flex-wrap items-center gap-2">
						{wizardSteps.map((step, index) => {
							const isCurrent = index === clampedStep;
							const isDone = index < clampedStep;
							return (
								<li className="flex items-center gap-2" key={step.id}>
									<button
										type="button"
										onClick={() => setActiveStep(index)}
										className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
											isCurrent
												? "border-primary bg-primary text-primary-foreground shadow-xs"
												: isDone
													? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
													: "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
										}`}
									>
										<span
											className={`inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold ${
												isCurrent
													? "bg-white/20 text-white"
													: isDone
														? "bg-emerald-600 text-white"
														: "bg-slate-200 text-slate-700"
											}`}
										>
											{isDone ? <CheckIcon className="size-3" /> : index + 1}
										</span>
										<span className="max-w-44 truncate">{step.title}</span>
									</button>
									{index < wizardSteps.length - 1 ? (
										<span
											aria-hidden="true"
											className="hidden h-px w-4 bg-slate-200 sm:inline-block"
										/>
									) : null}
								</li>
							);
						})}
					</ol>
				</nav>
			) : null}

			{currentStep ? renderStepBody(currentStep, clampedStep) : null}

			{editable &&
			(!useWizard || clampedStep === totalSteps - 1) &&
			extra.length > 0 ? (
				<div className="space-y-3 border-t border-slate-200 pt-5">
					<h4 className="text-sm font-semibold">Additional details</h4>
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

			{useWizard || wizardFooter ? (
				<div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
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
							<span className="text-xs font-medium text-slate-500">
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
