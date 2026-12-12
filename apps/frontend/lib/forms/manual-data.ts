import { layoutForCode, type FormLayout, type LayoutBlock } from "./layouts";

/** Manual-only values live beside a bespoke service's computed payload. */
export const MANUAL_DATA_KEY = "__manual";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function valueAt(data: unknown, path: string): unknown {
	let current = data;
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

function setPath(
	target: Record<string, unknown>,
	path: string,
	value: unknown,
): void {
	const keys = path.split(".");
	let current = target;
	for (const key of keys.slice(0, -1)) {
		const next = current[key];
		if (!isRecord(next)) current[key] = {};
		current = current[key] as Record<string, unknown>;
	}
	current[keys.at(-1) ?? path] = value;
}

function blocksFor(layout: FormLayout): LayoutBlock[] {
	const blocks: LayoutBlock[] = [];
	for (const section of layout.sections) {
		if (section.blocks) {
			blocks.push(...section.blocks);
			continue;
		}
		if (section.fields?.length) {
			blocks.push({ type: "fields", fields: section.fields });
		}
		for (const table of section.tables ?? []) {
			blocks.push({ type: "table", table });
		}
		if (section.checklist?.length) {
			blocks.push({ type: "checklist", items: section.checklist });
		}
	}
	return blocks;
}

/** Extract only descriptor-owned editable values; computed columns never persist. */
export function editableFormData(
	layout: FormLayout,
	data: unknown,
): Record<string, unknown> {
	const manual: Record<string, unknown> = {};
	for (const block of blocksFor(layout)) {
		if (block.type === "fields") {
			for (const field of block.fields) {
				const value = valueAt(data, field.key);
				if (!field.readOnly && value !== undefined) {
					setPath(manual, field.key, value);
				}
			}
			continue;
		}
		if (block.type === "checklist") {
			for (const item of block.items) {
				const value = valueAt(data, item.key);
				if (typeof value === "boolean") setPath(manual, item.key, value);
			}
			continue;
		}
		if (block.type !== "table" || !block.table.editable || !block.table.path) {
			continue;
		}
		const rows = valueAt(data, block.table.path);
		if (!Array.isArray(rows)) continue;
		const columns = block.table.columns.filter((column) => !column.readOnly);
		const editableRows = rows.map((row) => {
			if (!isRecord(row)) return {};
			return Object.fromEntries(
				columns.flatMap((column) =>
					row[column.key] === undefined ? [] : [[column.key, row[column.key]]],
				),
			);
		});
		setPath(manual, block.table.path, editableRows);
	}

	for (const section of layout.sections) {
		for (const slot of section.signatures ?? []) {
			for (const key of [
				slot.nameKey,
				slot.designationKey,
				slot.dateKey,
				slot.secondaryNameKey,
			]) {
				const value = key ? valueAt(data, key) : undefined;
				if (key && value !== undefined) setPath(manual, key, value);
			}
		}
	}
	return manual;
}

function mergeManual(base: unknown, manual: unknown): unknown {
	if (Array.isArray(base) && Array.isArray(manual)) {
		// NOTE: a shorter manual table means trailing rows were removed on purpose.
		return manual.map((row, index) =>
			index >= base.length ? row : mergeManual(base[index], row),
		);
	}
	if (isRecord(base) && isRecord(manual)) {
		return Object.fromEntries(
			Array.from(new Set([...Object.keys(base), ...Object.keys(manual)])).map(
				(key) => [
					key,
					manual[key] === undefined
						? base[key]
						: mergeManual(base[key], manual[key]),
				],
			),
		);
	}
	return manual;
}

// NOTE: `cloCode`/`ploCode` are read-only, server-derived; strip stale saved copies so saved data can't shadow or swap them.
function stripSavedOutcomeCodes(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(stripSavedOutcomeCodes);
	if (!isRecord(value)) return value;
	const poisonedSwap =
		typeof value.cloCode === "string" &&
		typeof value.ploCode === "string" &&
		value.cloCode === value.ploCode;
	// NOTE: `cloCode`/`cloPloCode` must hold a CLO; a saved `PLO…` value is poisoned read-only data; server re-derives it.
	const poisonedCloCode =
		(typeof value.cloCode === "string" && /^PLO/i.test(value.cloCode.trim())) ||
		(typeof value.cloPloCode === "string" &&
			/^PLO/i.test(value.cloPloCode.trim()));
	return Object.fromEntries(
		Object.entries(value)
			.filter(
				([key]) =>
					!(poisonedSwap && (key === "cloCode" || key === "ploCode")) &&
					!((key === "cloCode" || key === "cloPloCode") && poisonedCloCode),
			)
			.map(([key, item]) => [
				key,
				// `cloPloMapping.ploCode` is read-only (Plo.code); strip saved copies.
				key === "cloPloMapping" && Array.isArray(item)
					? item.map((row) =>
							isRecord(row)
								? Object.fromEntries(
										Object.entries(row).filter(([k]) => k !== "ploCode"),
									)
								: row,
						)
					: stripSavedOutcomeCodes(item),
			]),
	);
}

// NOTE: fixed (non-addable) tables are server-shaped — surplus saved rows are
// phantom seeds (program-wide source lists over-seed them) and would otherwise
// merge in without identity fields like cloCode. Addable tables keep extras.
function truncateFixedTableRows(
	base: Record<string, unknown>,
	saved: Record<string, unknown>,
	layout: FormLayout,
): void {
	for (const block of blocksFor(layout)) {
		if (block.type !== "table") continue;
		const { table } = block;
		if (!table.editable || table.addable || !table.path) continue;
		const baseRows = valueAt(base, table.path);
		const savedRows = valueAt(saved, table.path);
		if (
			Array.isArray(baseRows) &&
			Array.isArray(savedRows) &&
			savedRows.length > baseRows.length
		) {
			setPath(saved, table.path, savedRows.slice(0, baseRows.length));
		}
	}
}

/** Overlay saved manual values without replacing assembled/computed payload fields. */
export function applyManualData<T>(
	payload: T,
	formData: unknown,
	layout?: FormLayout,
): T {
	const manual = isRecord(formData) ? formData[MANUAL_DATA_KEY] : undefined;
	if (!isRecord(manual)) return payload;
	const base = isRecord(payload) ? { ...payload } : payload;
	if (isRecord(base)) delete base[MANUAL_DATA_KEY];
	let saved = stripSavedOutcomeCodes(manual);
	// NOTE: `__manual` should hold only `!readOnly` keys; re-filter to drop stale read-only `cloCode`/`ploCode` (e.g. `cloCode=PLOx`) before merging.
	if (layout) {
		saved = editableFormData(layout, saved);
		if (isRecord(base) && isRecord(saved)) {
			truncateFixedTableRows(base, saved, layout);
		}
	}
	return mergeManual(base, saved) as T;
}

/** Keep local manual edits when a bespoke save returns a computed-only payload. */
export function withEditableFormData<T>(
	code: string,
	payload: T,
	data: unknown,
): T {
	const layout = layoutForCode(code);
	return layout
		? (mergeManual(payload, editableFormData(layout, data)) as T)
		: payload;
}
