"use client";

import { useAtomValue } from "jotai";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";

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
	LayoutHeading,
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
												update(index, { stage: stage || null })
											}
											options={[
												{ value: "", label: "—" },
												{ value: "i", label: "I" },
												{ value: "p", label: "P" },
												{ value: "d", label: "D" },
											]}
											value={String(row.stage ?? "")}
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
		<div className="flex items-start gap-4 py-1.5">
			<label className="text-muted-foreground w-48 shrink-0 text-sm font-medium">
				{field.label}
				{field.source ? (
					<span className="block text-xs font-normal">{field.source}</span>
				) : null}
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
								className="px-3 py-2 pr-4 font-medium whitespace-nowrap"
								key={column.key}
							>
								{column.label}
								{column.source ? (
									<span className="block text-xs font-normal">
										{column.source}
									</span>
								) : null}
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
					<span>
						{item.label}
						{item.source ? (
							<span className="text-muted-foreground block text-xs">
								{item.source}
							</span>
						) : null}
					</span>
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
					return block.fields.length ? (
						<dl className="divide-y" key={`fields-${index}`}>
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
					) : null;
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

/** Editable counterpart of `FormLayoutView`, driven by the same descriptor. */
export function FormLayoutEditor({
	data,
	layout,
	editable,
	fieldOptions,
	onChange,
}: {
	data: unknown;
	layout: FormLayout;
	editable: boolean;
	fieldOptions?: FieldOptions;
	onChange: (data: unknown) => void;
}) {
	if (!editable) return <FormLayoutView data={data} layout={layout} />;

	const extra = Object.entries(unconsumedFormData(data, layout) ?? {}).filter(
		([key]) => !INTERNAL_KEYS.has(key),
	);
	const update = (path: string, value: unknown) =>
		onChange(setPath(data, path, value));

	return (
		<section className="bg-card space-y-5 rounded-xl border p-5 shadow-sm sm:p-6">
			<LayoutHeading layout={layout} />
			{layout.sections.map((section, index) => (
				<div
					className={index === 0 ? "space-y-3" : "space-y-3 border-t pt-5"}
					key={`${section.title}-${index}`}
				>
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
			))}
			{extra.length > 0 ? (
				<div className="space-y-3 border-t pt-5">
					<h4 className="text-sm font-semibold">Other filed data</h4>
					{/* shortcut: nested values without descriptor columns stay read-only; add a column when editing is needed. */}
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
