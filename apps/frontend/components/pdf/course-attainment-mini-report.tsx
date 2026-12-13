/** Faculty Course Attainment Mini-Report — compact 1–2 page PDF. */
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import {
	AdvisoryNarrativePdfSection,
	type MiniReportAdvisoryNarrative,
} from "@/components/pdf/advisory-narrative-section";
import { humanizeStatus } from "@/lib/constants/obe";

import { programLabel } from "./program-label";

const styles = StyleSheet.create({
	page: { padding: 32, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
	brand: {
		fontSize: 8,
		color: "#555",
		textTransform: "uppercase",
		letterSpacing: 1,
	},
	institution: { fontSize: 12, fontWeight: 700, marginTop: 2 },
	title: { fontSize: 16, fontWeight: 700, marginTop: 8 },
	sub: { fontSize: 9, color: "#555", marginTop: 2 },
	metaGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 10, gap: 8 },
	metaItem: { width: "30%", marginBottom: 4 },
	metaLabel: { fontSize: 7, color: "#666", textTransform: "uppercase" },
	metaValue: { fontSize: 9 },
	kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
	kpi: {
		flexGrow: 1,
		minWidth: 90,
		border: "1pt solid #ddd",
		borderRadius: 4,
		padding: 6,
	},
	kpiLabel: { fontSize: 7, color: "#666" },
	kpiValue: { fontSize: 13, fontWeight: 700, marginTop: 2 },
	divider: { borderBottom: "1pt solid #ddd", marginVertical: 8 },
	table: { marginTop: 8 },
	tr: { flexDirection: "row", borderBottom: "0.5pt solid #eee" },
	th: { fontSize: 7, fontWeight: 700, padding: 3, backgroundColor: "#f3f4f6" },
	td: { fontSize: 8, padding: 3 },
	pill: {
		fontSize: 7,
		borderRadius: 4,
		paddingHorizontal: 4,
		paddingVertical: 1,
	},
	sectionTitle: {
		fontSize: 10,
		fontWeight: 700,
		marginTop: 10,
		marginBottom: 4,
	},
	note: { fontSize: 8, color: "#555" },
	footer: { marginTop: 14, borderTop: "1pt solid #ddd", paddingTop: 8 },
	sigRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		marginTop: 16,
	},
	sigBox: { width: "45%", borderTop: "1pt solid #111", paddingTop: 4 },
});

export interface CourseMiniCloRow {
	cloCode: string;
	cloDescription: string;
	mappedPlos: string[];
	weightedAvgPct: number | null;
	cloAttainmentRatePct: number | null;
	level: string | null;
	status: string;
}

export interface CourseAttainmentMiniReportProps {
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	facultyName: string;
	programChairName?: string;
	summary: {
		averagePct: number | null;
		level: string | null;
		belowCount: number;
		totalCount: number;
		cloAttainmentRatePct?: number | null;
		atRiskStudentsCount?: number | null;
		atRiskFlagsCount?: number | null;
	};
	atRiskCount?: number;
	rows: CourseMiniCloRow[];
	cqiEntries?: { cloCode: string; status: string; note?: string }[];
	facultyReflection?: string;
	advisoryNarrative?: MiniReportAdvisoryNarrative | null;
	generatedAt?: string;
}

function pct(value: number | null | undefined): string {
	return value == null ? "—" : `${value.toFixed(1)}%`;
}

function pill(status: string) {
	const h = humanizeStatus(status);
	return (
		<Text style={[styles.pill, { backgroundColor: "#eef2ff" }]}>{h.label}</Text>
	);
}

export function CourseAttainmentMiniReport(p: CourseAttainmentMiniReportProps) {
	return (
		<Document
			author="Obelisk"
			title="Course Attainment Mini-Report"
			subject="Faculty CLO attainment"
		>
			<Page size="A4" style={styles.page} wrap>
				<Text style={styles.brand}>Obelisk · Outcome-Based Education</Text>
				<Text style={styles.institution}>
					Jose Maria College Foundation, Inc.
				</Text>
				<Text style={styles.title}>Course Attainment Mini-Report</Text>
				<Text style={styles.sub}>
					{p.course.code} — {p.course.title} · Section {p.sectionCode} ·{" "}
					{programLabel(p.program.code, p.program.name)}
				</Text>
				<Text style={styles.sub}>
					{p.term.schoolYear} {p.term.semester} · Faculty: {p.facultyName}
				</Text>

				<View style={styles.metaGrid}>
					<View style={styles.metaItem}>
						<Text style={styles.metaLabel}>Academic Term</Text>
						<Text style={styles.metaValue}>
							{p.term.schoolYear} {p.term.semester}
						</Text>
					</View>
					<View style={styles.metaItem}>
						<Text style={styles.metaLabel}>Generated</Text>
						<Text style={styles.metaValue}>
							{new Date(p.generatedAt ?? Date.now()).toLocaleDateString()}
						</Text>
					</View>
				</View>

				<View style={styles.kpiRow}>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>Mean Composite Attainment (%)</Text>
						<Text style={styles.kpiValue}>{pct(p.summary.averagePct)}</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>
							CLO Attainment Rate (% of Assessed Students Meeting CLO Target
							(Default &gt;=70%; equals Enrolled at 100% completeness))
						</Text>
						<Text style={styles.kpiValue}>
							{pct(p.summary.cloAttainmentRatePct)}
						</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>CLOs Below 70%</Text>
						<Text style={styles.kpiValue}>
							{p.summary.belowCount} / {p.summary.totalCount}
						</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>At-Risk Student Count</Text>
						<Text style={styles.kpiValue}>
							{p.atRiskCount ?? p.summary.atRiskStudentsCount ?? 0}
						</Text>
					</View>
				</View>

				<View style={styles.divider} />

				<View style={styles.table}>
					<View style={styles.tr}>
						<Text style={[styles.th, { width: "12%" }]}>CLO</Text>
						<Text style={[styles.th, { width: "34%" }]}>Statement</Text>
						<Text style={[styles.th, { width: "16%" }]}>Mapped PLO</Text>
						<Text style={[styles.th, { width: "14%" }]}>Composite Avg %</Text>
						<Text style={[styles.th, { width: "14%" }]}>
							CLO Attainment Rate
						</Text>
						<Text style={[styles.th, { width: "10%" }]}>Status</Text>
					</View>
					{p.rows.map((row) => (
						<View key={row.cloCode} style={styles.tr} wrap={false}>
							<Text style={[styles.td, { width: "12%" }]}>{row.cloCode}</Text>
							<Text style={[styles.td, { width: "34%" }]}>
								{row.cloDescription}
							</Text>
							<Text style={[styles.td, { width: "16%" }]}>
								{row.mappedPlos.length ? row.mappedPlos.join(", ") : "—"}
							</Text>
							<Text style={[styles.td, { width: "14%" }]}>
								{pct(row.weightedAvgPct)}
							</Text>
							<Text style={[styles.td, { width: "14%" }]}>
								{pct(row.cloAttainmentRatePct)}
							</Text>
							<Text style={[styles.td, { width: "10%" }]}>
								{pill(row.status)}
							</Text>
						</View>
					))}
				</View>

				<View wrap={false}>
					<Text style={styles.sectionTitle}>CQI Entries (NOT MET)</Text>
					{(p.cqiEntries ?? []).length === 0 ? (
						<Text style={styles.note}>No CQI entries.</Text>
					) : (
						p.cqiEntries!.map((entry, i) => (
							<Text key={i} style={styles.note}>
								• {entry.cloCode} {pill(entry.status)} {entry.note ?? ""}
							</Text>
						))
					)}
				</View>

				{/* NOTE: blank reflection leaves no heading-sized gap in the PDF. */}
				{p.facultyReflection?.trim() ? (
					<View wrap={false}>
						<Text style={styles.sectionTitle}>Faculty Reflection</Text>
						<Text style={styles.note}>{p.facultyReflection.trim()}</Text>
					</View>
				) : null}

				<AdvisoryNarrativePdfSection narrative={p.advisoryNarrative} />

				<View style={styles.footer} wrap={false}>
					<View style={styles.sigRow}>
						<View style={styles.sigBox}>
							<Text>Prepared by (Faculty): {p.facultyName}</Text>
							<Text style={styles.note}>
								{new Date(p.generatedAt ?? Date.now()).toLocaleString()}
							</Text>
						</View>
						<View style={styles.sigBox}>
							<Text>
								Reviewed / Noted by (Program Chair): {p.programChairName ?? ""}
							</Text>
							<Text style={styles.note}> </Text>
						</View>
					</View>
				</View>
			</Page>
		</Document>
	);
}
