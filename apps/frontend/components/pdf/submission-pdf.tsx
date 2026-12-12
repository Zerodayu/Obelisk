/**
 * Purpose-built PDF for one form submission's stored data.
 *
 * Fed a full `FormSubmissionRecord` (detail endpoint), it lays out the
 * standard header, a body walked generically from `formData`, and the manual's
 * signature footer. Kept free of Tailwind/`html2canvas` — react-pdf primitives
 * are the print layout, so the document is not a screenshot of the web form.
 */

import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

// NOTE: reuse the strict filed-view pure helpers so PDF output cannot drift from FormLayoutView.
import {
	columnValue,
	getPath,
	groupTableRows,
	layoutSectionBlocks,
	tableRows,
	visibleTableRows,
} from "@/components/forms/form-layout";
import { applyDerivedFields } from "@/lib/forms/coverage";
import {
	formatSignatureTimestamp,
	readSignatureName,
	resolveDigitalSignature,
} from "@/lib/forms/digital-signature";
import {
	type ChecklistItem,
	type Column,
	type FormLayout,
	type Section,
	type SignatureSlot,
	type TableSpec,
	layoutForCode,
} from "@/lib/forms/layouts";
import { applyManualData } from "@/lib/forms/manual-data";
import { responsiblePartyLabel } from "@/lib/forms/responsible-party";
import { roleLabel, type UserRole } from "@/lib/roles";
import {
	FORM_STATUS_LABELS,
	type FormSubmissionRecord,
} from "@/lib/store/atoms/forms";

const styles = StyleSheet.create({
	page: {
		paddingTop: 40,
		paddingHorizontal: 36,
		paddingBottom: 40,
		fontFamily: "Helvetica",
		fontSize: 9,
		lineHeight: 1.4,
		color: "#1f2937",
	},
	brand: {
		fontSize: 7,
		letterSpacing: 1,
		color: "#6b7280",
		textTransform: "uppercase",
	},
	institution: { fontFamily: "Helvetica-Bold", fontSize: 14, marginTop: 2 },
	title: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 12 },
	code: { fontSize: 8, color: "#6b7280", marginTop: 2 },
	divider: {
		borderBottomWidth: 1,
		borderBottomColor: "#d1d5db",
		marginTop: 10,
		marginBottom: 10,
	},
	metaGrid: { flexDirection: "row", flexWrap: "wrap" },
	metaItem: { width: "50%", paddingVertical: 3, paddingRight: 8 },
	metaLabel: {
		fontSize: 7,
		color: "#6b7280",
		textTransform: "uppercase",
		letterSpacing: 0.5,
	},
	metaValue: { fontSize: 9, marginTop: 1 },
	section: { marginTop: 12 },
	sectionTitle: {
		fontFamily: "Helvetica-Bold",
		fontSize: 10,
		color: "#111827",
		marginBottom: 3,
	},
	field: {
		flexDirection: "row",
		paddingVertical: 3,
		borderBottomWidth: 0.5,
		borderBottomColor: "#e5e7eb",
	},
	fieldLabel: { width: "35%", color: "#4b5563", paddingRight: 8 },
	fieldValue: { width: "65%" },
	note: { fontSize: 8, color: "#6b7280", fontStyle: "italic" },
	sectionDescription: { fontSize: 7.5, color: "#6b7280", marginBottom: 3 },
	noteBlock: { fontSize: 8, color: "#6b7280", marginTop: 2 },
	checklistItem: { flexDirection: "row", paddingVertical: 1 },
	checklistMark: { width: 12 },
	metadataRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 4 },
	metadataItem: { flexDirection: "row", marginRight: 10, fontSize: 7.5 },
	metadataLabel: { color: "#6b7280" },
	metadataValue: { fontFamily: "Helvetica-Bold", marginLeft: 3 },
	signatureGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
	signatureCol: { width: "50%", paddingRight: 8, paddingVertical: 4 },
	signatureRole: { fontSize: 8, fontFamily: "Helvetica-Bold" },
	signatureLine: {
		borderTopWidth: 0.5,
		borderTopColor: "#9ca3af",
		marginTop: 20,
	},
	signatureMetaSmall: { fontSize: 7.5, color: "#6b7280", marginTop: 3 },
	tableTitle: { fontSize: 7.5, fontFamily: "Helvetica-Bold", marginTop: 4 },
	table: { borderWidth: 0.5, borderColor: "#d1d5db", marginTop: 2 },
	tableHeaderRow: { flexDirection: "row", backgroundColor: "#f3f4f6" },
	tableRow: {
		flexDirection: "row",
		borderTopWidth: 0.5,
		borderTopColor: "#d1d5db",
	},
	tableCell: { flex: 1, padding: 3, fontSize: 7.5 },
	tableHeaderCell: {
		flex: 1,
		padding: 3,
		fontSize: 7.5,
		fontFamily: "Helvetica-Bold",
	},
	bullet: { flexDirection: "row", paddingVertical: 1 },
	bulletDot: { width: 8 },
	footer: {
		marginTop: 20,
		paddingTop: 8,
		borderTopWidth: 1,
		borderTopColor: "#d1d5db",
	},
	footerTitle: { fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 4 },
	signatureRow: { paddingVertical: 2 },
	signatureMain: { fontSize: 8.5 },
	signatureMeta: { fontSize: 7.5, color: "#6b7280" },
});

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatScalar(value: unknown): string {
	if (value === null || value === undefined) return "—";
	if (typeof value === "boolean") return value ? "Yes" : "No";
	if (typeof value === "string") return value.trim() === "" ? "—" : value;
	if (typeof value === "number") return String(value);
	return JSON.stringify(value);
}

/** `courseCode` / `course_code` -> `Course Code`. */
function humanize(key: string): string {
	const spaced = key
		.replace(/[_-]+/g, " ")
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.trim();
	return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function isPrimitiveValue(
	value: unknown,
): value is string | number | boolean | null {
	return (
		value === null ||
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "boolean"
	);
}

/** Strict filed cells stay blank when empty and never fall back to raw JSON. */
function blockText(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	if (isPrimitiveValue(value))
		return typeof value === "boolean" ? (value ? "☒" : "☐") : String(value);
	if (Array.isArray(value)) {
		if (value.length === 0) return "";
		if (value.every(isPrimitiveValue)) {
			return value.map((item) => String(item ?? "")).join(", ");
		}
		return value
			.map((item) => blockText(item))
			.filter(Boolean)
			.join("\n");
	}
	const entries = Object.entries(value as Record<string, unknown>).filter(
		([, item]) => item !== null && item !== undefined && item !== "",
	);
	if (entries.length === 0) return "";
	return entries.map(([key, item]) => `${key}: ${blockText(item)}`).join("; ");
}

/** Same value formatting as strict `renderValue`, reduced to plain text for react-pdf. */
export function filedText(
	value: unknown,
	format?: Column["format"],
	suffix?: string,
): string {
	if (value === null || value === undefined) return "";
	if (format === "matrix") return matrixText(value);
	if (!isPrimitiveValue(value)) return blockText(value);
	if (typeof value === "boolean") return value ? "☒" : "☐";
	if (format === "date" && typeof value === "string") {
		const date = new Date(value);
		if (!Number.isNaN(date.getTime())) {
			return date.toLocaleDateString("en-US", {
				day: "2-digit",
				month: "2-digit",
				year: "numeric",
			});
		}
	}
	if (format === "yesNo" && typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		if (["true", "yes", "y", "1"].includes(normalized)) return "☒";
		if (["false", "no", "n", "0"].includes(normalized)) return "☐";
	}
	// NOTE: `percent` implies the unit; `suffix` is for anything else.
	const unit = format === "percent" ? "%" : (suffix ?? "");
	return `${String(value)}${unit}`;
}

// NOTE: react-pdf's built-in Helvetica lacks ☐/☒/↪/⚑/Σ/≥/≤; emit ASCII equivalents.
const PDF_GLYPHS: Array<[RegExp, string]> = [
	[/↪/g, "->"],
	[/⚑/g, "!"],
	[/Σ/g, "Sum"],
	[/≥/g, ">="],
	[/≤/g, "<="],
	[/≠/g, "!="],
	[/×/g, "x"],
	[/÷/g, "/"],
	[/→/g, "->"],
	[/↑/g, "^"],
	[/↓/g, "v"],
	[/…/g, "..."],
];

function pdfSafe(text: string): string {
	return PDF_GLYPHS.reduce(
		(acc, [pattern, replacement]) => acc.replace(pattern, replacement),
		text.replace(/☑|☒/g, "[x]").replace(/☐/g, "[ ]"),
	);
}

/** Matrix cell as `PLO · STAGE · CLOs` lines (react-pdf cannot nest tables in a cell). */
function matrixText(value: unknown): string {
	if (!Array.isArray(value)) return "";
	return value
		.filter(
			(row): row is Record<string, unknown> =>
				typeof row === "object" && row !== null && !Array.isArray(row),
		)
		.map((row) => {
			const clos = Array.isArray(row.cloCodes)
				? row.cloCodes.join(", ")
				: String(row.cloCodes ?? "");
			const stage = row.stage ? String(row.stage).toUpperCase() : "";
			return [String(row.ploCode ?? ""), stage, clos]
				.filter(Boolean)
				.join(" · ");
		})
		.join("\n");
}

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<View style={styles.field}>
			<Text style={styles.fieldLabel}>{label}</Text>
			<View style={styles.fieldValue}>{children}</View>
		</View>
	);
}

function Table({ rows }: { rows: Record<string, unknown>[] }) {
	const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
	return (
		<View style={styles.table}>
			<View style={styles.tableHeaderRow}>
				{columns.map((column) => (
					<Text key={column} style={styles.tableHeaderCell}>
						{humanize(column)}
					</Text>
				))}
			</View>
			{rows.map((row, index) => (
				<View key={index} style={styles.tableRow} wrap={false}>
					{columns.map((column) => (
						<Text key={column} style={styles.tableCell}>
							{formatScalar(row[column])}
						</Text>
					))}
				</View>
			))}
		</View>
	);
}

/**
 * Renders any `formData` shape: objects become label/value rows, arrays of
 * objects become tables, everything else lists or prints. Depth is capped so a
 * pathological payload cannot recurse forever.
 *
 * shortcut: one generic data-walk layout for every form; add a bespoke document
 * for a form only if its data reads badly this way.
 */
function renderValue(value: unknown, depth: number): ReactNode {
	if (depth > 3) return <Text>{JSON.stringify(value)}</Text>;

	if (Array.isArray(value)) {
		if (value.length === 0) return <Text style={styles.note}>None</Text>;
		if (value.every(isRecord)) return <Table rows={value} />;
		if (value.every((item) => !isRecord(item) && !Array.isArray(item))) {
			return (
				<View>
					{value.map((item, index) => (
						<View key={index} style={styles.bullet}>
							<Text style={styles.bulletDot}>•</Text>
							<Text style={{ flex: 1 }}>{formatScalar(item)}</Text>
						</View>
					))}
				</View>
			);
		}
		return <Text>{JSON.stringify(value)}</Text>;
	}

	if (isRecord(value)) {
		return (
			<View>
				{Object.entries(value).map(([key, nested]) => (
					<Field key={key} label={humanize(key)}>
						{renderValue(nested, depth + 1)}
					</Field>
				))}
			</View>
		);
	}

	return <Text>{formatScalar(value)}</Text>;
}

/** One top-level `formData` key: scalar -> field row, object/array -> section. */
function renderEntry(key: string, value: unknown) {
	if (isRecord(value) || Array.isArray(value)) {
		return (
			<View key={key} style={styles.section}>
				<Text style={styles.sectionTitle}>{humanize(key)}</Text>
				{renderValue(value, 1)}
			</View>
		);
	}
	return (
		<Field key={key} label={humanize(key)}>
			{renderValue(value, 1)}
		</Field>
	);
}

function PdfChecklist({
	data,
	items,
}: {
	data: unknown;
	items: ChecklistItem[];
}) {
	if (!items.length) return null;
	return (
		<View>
			{items.map((item) => {
				const checked = getPath(data, item.key) === true;
				return (
					<View key={item.key} style={styles.checklistItem}>
						<Text style={styles.checklistMark}>{checked ? "[x]" : "[ ]"}</Text>
						<Text style={{ flex: 1 }}>{pdfSafe(item.label)}</Text>
					</View>
				);
			})}
		</View>
	);
}

/** Strict canonical table; mirrors `DataTable` strict mode (filedPath, staticRows, blank rows, groups). */
function PdfTable({ data, spec }: { data: unknown; spec: TableSpec }) {
	const path = spec.filedPath ?? spec.path;
	const stored = path ? getPath(data, path) : spec.staticRows;
	// NOTE: mirror DataTable — record-shaped and static tables render verbatim.
	const padToMinimum =
		Boolean(path) &&
		(spec.rowPath !== undefined ||
			stored === undefined ||
			stored === null ||
			Array.isArray(stored));
	const value = tableRows(stored, spec);
	const groups = groupTableRows(value, spec);
	const columns = spec.filedColumns ?? spec.columns;
	const grouped = groups.length === 0 ? [{ label: "", entries: [] }] : groups;

	return (
		<View>
			{spec.title ? (
				<Text style={styles.tableTitle}>{pdfSafe(spec.title)}</Text>
			) : null}
			{grouped.map((group) => {
				// NOTE: padded rows carry `{}` cells, which render blank via filedText.
				const rows = padToMinimum
					? visibleTableRows(group.entries, spec, columns)
					: group.entries;
				return (
					<View key={group.label} style={{ marginTop: 2 }}>
						{spec.groupBy && group.label ? (
							<Text style={styles.tableTitle}>{pdfSafe(group.label)}</Text>
						) : null}
						<View style={styles.table}>
							<View style={styles.tableHeaderRow}>
								{columns.map((column) => (
									<Text key={column.key} style={styles.tableHeaderCell}>
										{pdfSafe(column.label)}
									</Text>
								))}
							</View>
							{rows.map((entry, rowIndex) => (
								<View
									key={`${group.label}-${entry.index}-${rowIndex}`}
									style={styles.tableRow}
									wrap={false}
								>
									{columns.map((column) => (
										<Text key={column.key} style={styles.tableCell}>
											{entry.index === -1
												? ""
												: pdfSafe(
														filedText(
															columnValue(entry.row, column),
															column.format,
															column.suffix,
														),
													)}
										</Text>
									))}
								</View>
							))}
						</View>
					</View>
				);
			})}
		</View>
	);
}

function PdfSignatureBlock({
	data,
	signatures,
}: {
	data: unknown;
	signatures?: SignatureSlot[];
}) {
	if (!signatures?.length) return null;
	const value = (key: string | undefined, date = false) => {
		const stored = key ? getPath(data, key) : undefined;
		if (stored === null || stored === undefined || stored === "") return "";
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
		const text = readSignatureName(stored);
		return text || "";
	};
	return (
		<View style={styles.signatureGrid} wrap={false}>
			{signatures.map((slot) => {
				const sig = resolveDigitalSignature(data, slot);
				const signedStamp = formatSignatureTimestamp(sig.signedAt);
				const statusText = sig.signed
					? `[x] Digitally signed by ${sig.name || value(slot.nameKey)}${signedStamp ? ` (${signedStamp})` : ""}`
					: sig.returned
						? `[ ] Returned for revision`
						: `[ ] Awaiting ${sig.expectedRole} digital sign-off`;
				return (
					<View key={slot.role} style={styles.signatureCol}>
						<Text style={styles.signatureRole}>{slot.role}</Text>
						<Text style={styles.signatureMetaSmall}>
							Name: {sig.name || value(slot.nameKey)}
						</Text>
						{slot.secondaryNameKey ? (
							<Text style={styles.signatureMetaSmall}>
								{slot.secondaryLabel ?? "Name"}: {value(slot.secondaryNameKey)}
							</Text>
						) : null}
						{slot.designationKey ? (
							<Text style={styles.signatureMetaSmall}>
								Designation: {value(slot.designationKey)}
							</Text>
						) : null}
						<Text style={styles.signatureMetaSmall}>{statusText}</Text>
						{slot.dateKey ? (
							<Text style={styles.signatureMetaSmall}>
								Date: {value(slot.dateKey, true)}
							</Text>
						) : null}
					</View>
				);
			})}
		</View>
	);
}

function PdfSection({
	data,
	section,
	index,
}: {
	data: unknown;
	section: Section;
	index: number;
}) {
	return (
		<View style={styles.section} key={`${section.title}-${index}`} wrap>
			<Text style={styles.sectionTitle}>{pdfSafe(section.title)}</Text>
			{section.description ? (
				<Text style={styles.sectionDescription}>
					{pdfSafe(section.description)}
				</Text>
			) : null}
			{layoutSectionBlocks(section).map((block, blockIndex) => {
				if (block.type === "fields") {
					if (!block.fields.length) return null;
					return (
						<View key={`fields-${blockIndex}`}>
							{block.fields.map((field) => (
								<Field key={field.key} label={pdfSafe(field.label)}>
									<Text>
										{pdfSafe(
											filedText(
												getPath(data, field.key),
												field.format,
												field.suffix,
											),
										)}
									</Text>
								</Field>
							))}
						</View>
					);
				}
				if (block.type === "table") {
					if (block.table.hiddenInFiled) return null;
					return (
						<PdfTable
							data={data}
							key={block.table.path ?? block.table.title ?? blockIndex}
							spec={block.table}
						/>
					);
				}
				if (block.type === "checklist") {
					return (
						<PdfChecklist
							data={data}
							items={block.items}
							key={`checklist-${blockIndex}`}
						/>
					);
				}
				return (
					<Text key={`note-${blockIndex}`} style={styles.noteBlock}>
						{pdfSafe(block.text)}
					</Text>
				);
			})}
			<PdfSignatureBlock data={data} signatures={section.signatures} />
		</View>
	);
}

/** Strict canonical body from the shared `FormLayout` registry; no raw-data dump. */
function LayoutBody({ data, layout }: { data: unknown; layout: FormLayout }) {
	return (
		<View>
			{layout.metadata?.length ? (
				<View style={styles.metadataRow}>
					{layout.metadata.map((item) => (
						<Text key={item.label} style={styles.metadataItem}>
							<Text style={styles.metadataLabel}>{item.label}:</Text>
							<Text style={styles.metadataValue}>{pdfSafe(item.value)}</Text>
						</Text>
					))}
				</View>
			) : null}
			{layout.sections.map((section, index) => (
				<PdfSection
					data={data}
					index={index}
					key={`${section.title}-${index}`}
					section={section}
				/>
			))}
		</View>
	);
}

export function SubmissionPdf({
	submission,
}: {
	submission: FormSubmissionRecord;
}) {
	const formType = submission.formType;
	const meta = submission.formMeta ?? null;
	const rawData = isRecord(submission.formData) ? submission.formData : {};
	const layout = layoutForCode(formType?.code);
	// NOTE: canonical forms render the same strict layout + derived fields as the filed web view.
	// NOTE: OBE forms persist editable fields under `__manual`; merge first, then derive.
	const merged = applyManualData({ ...rawData }, rawData, layout);
	const data = layout
		? (applyDerivedFields(formType?.code ?? "", merged) as Record<
				string,
				unknown
			>)
		: merged;
	const entries = Object.entries(merged);
	const preparedAt = submission.submittedAt ?? submission.createdAt;
	const steps = [...(submission.approvalSteps ?? [])].sort(
		(a, b) => a.sequenceNo - b.sequenceNo,
	);

	const responsibleParty = meta
		? responsiblePartyLabel(
				meta.responsibleParty.preparers,
				meta.responsibleParty.chain,
			)
		: "";

	const metaItems = [
		{
			label: "Status",
			value: FORM_STATUS_LABELS[submission.status] ?? submission.status,
		},
		{ label: "PDCA phase", value: formType?.pdcaStage ?? "" },
		...(submission.submittedBy
			? [
					{
						label: "Submitted by",
						value: `${submission.submittedBy.name} (${roleLabel(
							submission.submittedBy.role as UserRole,
						)})`,
					},
				]
			: []),
		{ label: "Submitted at", value: new Date(preparedAt).toLocaleString() },
		...(meta ? [{ label: "Retention", value: meta.retention }] : []),
		...(meta?.deadline ? [{ label: "Deadline", value: meta.deadline }] : []),
		...(responsibleParty
			? [{ label: "Responsible party", value: responsibleParty }]
			: []),
	].filter((item) => item.value.length > 0);

	return (
		<Document
			author="Obelisk"
			subject={formType?.name ?? "Form data"}
			title={formType?.name ?? "Form"}
		>
			<Page size="A4" style={styles.page} wrap>
				<Text style={styles.brand}>Obelisk · Outcome-Based Education</Text>
				<Text style={styles.institution}>
					Jose Maria College Foundation, Inc.
				</Text>

				<Text style={styles.title}>{formType?.name ?? "Form submission"}</Text>
				{formType?.code ? (
					<Text style={styles.code}>{formType.code}</Text>
				) : null}

				<View style={styles.divider} />

				<View style={styles.metaGrid}>
					{metaItems.map((item) => (
						<View key={item.label} style={styles.metaItem}>
							<Text style={styles.metaLabel}>{item.label}</Text>
							<Text style={styles.metaValue}>{item.value}</Text>
						</View>
					))}
				</View>

				<View style={styles.divider} />

				{layout ? (
					<LayoutBody data={data} layout={layout} />
				) : entries.length > 0 ? (
					entries.map(([key, value]) => renderEntry(key, value))
				) : (
					<Text style={styles.note}>
						No form data recorded for this submission.
					</Text>
				)}

				<View style={styles.footer} wrap={false}>
					<Text style={styles.footerTitle}>Signatures</Text>
					{submission.submittedBy ? (
						<View style={styles.signatureRow}>
							<Text style={styles.signatureMain}>
								Prepared by {submission.submittedBy.name} —{" "}
								{roleLabel(submission.submittedBy.role as UserRole)}
							</Text>
							<Text style={styles.signatureMeta}>
								{new Date(preparedAt).toLocaleString()}
							</Text>
						</View>
					) : null}
					{steps.map((step) => {
						const role = roleLabel(step.approverRole as UserRole);
						const pending = step.decision === "pending";
						const verb = pending
							? "Awaiting"
							: step.decision === "approved"
								? "Approved by"
								: "Returned by";
						const signer = step.approver?.name
							? `${step.approver.name} · ${role}`
							: role;
						return (
							<View key={step.id} style={styles.signatureRow}>
								<Text style={styles.signatureMain}>
									{step.sequenceNo}. {verb} {signer}
								</Text>
								{step.decidedAt ? (
									<Text style={styles.signatureMeta}>
										{new Date(step.decidedAt).toLocaleString()}
									</Text>
								) : null}
								{step.comment ? (
									<Text style={styles.signatureMeta}>
										Comment: {step.comment}
									</Text>
								) : null}
							</View>
						);
					})}
				</View>
			</Page>
		</Document>
	);
}
