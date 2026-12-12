/**
 * Declarative layout for a manual form's edit and filed-submission views.
 * Titles and section labels come from the manual; provisional form IDs never
 * appear in code, routes, or UI (`apps/frontend/AGENTS.md`).
 *
 * The layout is a presentation description, not a schema: it never validates
 * or computes. Edit previews keep unnamed values under "Other filed data";
 * strict filed mode renders only the reference document.
 */

/** How a stored value is displayed. Absent = raw value. */
export type ValueFormat =
	| "date"
	| "percent"
	| "integer"
	| "decimal"
	| "yesNo"
	| "json"
	| "matrix";

export interface Field {
	/** Dotted path into `formData` (`"part1.facultyName"`). */
	key: string;
	label: string;
	/** Optional plain-English formula or instruction shown in header/field tooltip. */
	tooltip?: string;
	format?: ValueFormat;
	/** Rendered after the value, e.g. `"%"`. */
	suffix?: string;
	/** Computed or server-owned values stay visible but cannot be edited. */
	readOnly?: boolean;
	/** Mark as required in the UI (`*` + `aria-required`); validation stays authoritative. */
	required?: boolean;
	multiline?: boolean;
	options?: string[];
	/** Canonical source shown beside the label, using a stable form title. */
	source?: string;
}

export interface Column {
	key: string;
	label: string;
	/** Optional plain-English explanation/formula tooltip shown on the column header. */
	tooltip?: string;
	format?: ValueFormat;
	suffix?: string;
	readOnly?: boolean;
	/** Mark as required in the UI (`*` + `aria-required`); validation stays authoritative. */
	required?: boolean;
	multiline?: boolean;
	options?: string[];
	source?: string;
	/** Read a scalar stored under another key (for manual checkbox matrices). */
	valueKey?: string;
	/** Check this column when the scalar equals this value. */
	checkedValue?: string | number;
	/** Join several stored fields into one printed manual column. */
	joinKeys?: string[];
	joinWith?: string;
	/** Read one matching item from a nested array (for pivoted manual matrices). */
	arrayMatch?: {
		path: string;
		key: string;
		value: string | number;
		fields: string[];
		joinWith?: string;
	};
}

export interface TableSpec {
	/** Dotted path to an array of records — or a record, rendered key/value. */
	path?: string;
	/** Flatten a nested row array while retaining the parent row's fields. */
	rowPath?: string;
	/** Alternate payload path used only by the filed manual view. */
	filedPath?: string;
	/** Heading above the table; omit when the section title is enough. */
	title?: string;
	columns: Column[];
	/** Static manual rows when the table has no payload path. */
	staticRows?: Record<string, unknown>[];
	/** Minimum visible rows for a path-backed table (trailing blanks trimmed first); defaults to 3, `0` disables padding. */
	blankRows?: number;
	/** Hide editor display rows whose listed columns are all empty; stored data is preserved on save. */
	hideWhenAllBlank?: string[];
	emptyText?: string;
	/** Exact manual columns for filed view; editor columns may stay specialized. */
	filedColumns?: Column[];
	/** Omit editor-only helper tables from the filed manual. */
	hiddenInFiled?: boolean;
	/** Editable rows use the column flags; computed tables remain read-only. */
	editable?: boolean;
	addable?: boolean;
	removable?: boolean;
	/** UI guard mirroring a server-side row limit. */
	maxRows?: number;
	addLabel?: string;
	/** Group rows under the manual's sub-sections, using this row key. */
	groupBy?: string;
	/** Show only one group when a manual table is split into filed sections. */
	groupValue?: string;
	groupLabels?: Record<string, string>;
	/** Generated rows stay visible but cannot be changed or removed. */
	readOnlyWhenTrue?: string;
}

export interface ChecklistItem {
	key: string;
	label: string;
	source?: string;
}

export interface SignatureSlot {
	role: string;
	nameKey?: string;
	designationKey?: string;
	dateKey?: string;
	/** Second signer sharing one printed manual slot. */
	secondaryNameKey?: string;
	secondaryLabel?: string;
}

export type LayoutBlock =
	| { type: "fields"; fields: Field[] }
	| { type: "table"; table: TableSpec }
	| { type: "note"; text: string }
	| { type: "checklist"; items: ChecklistItem[] };

export interface Section {
	title: string;
	headingLevel?: 3 | 4 | 5;
	description?: string;
	/** Ordered manual blocks; legacy fields/tables remain a fallback. */
	blocks?: LayoutBlock[];
	fields?: Field[];
	tables?: TableSpec[];
	checklist?: ChecklistItem[];
	notes?: string[];
	signatures?: SignatureSlot[];
}

export interface FormLayout {
	/** The manual's form title, shown as the submission card heading. */
	title: string;
	/** Phase, evidence, deadline, retention and other printed metadata. */
	metadata?: Array<{ label: string; value: string }>;
	/** Printed manual approval-depth note shown above the filed document. */
	approval?: string;
	purpose?: string;
	sections: Section[];
}
