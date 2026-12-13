/** Faculty Term Report — all of one faculty's classes for a term, 1–2 page PDF. */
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

export interface FacultyTermCourseRow {
	courseCode: string;
	courseTitle?: string | null;
	sections: string[];
	meanAttainmentPct: number | null;
	cloAttainmentRatePct: number | null;
	atRiskStudentsCount: number;
}

export interface FacultyTermCloRow {
	cloCode: string;
	meanAttainmentPct: number | null;
	cloAttainmentRatePct: number | null;
	assessedCount: number;
}

/** NOTE: same composite rule as the course mini-report — status follows the mean composite, never the attainment rate. */
export function cloStatusFromComposite(
	meanAttainmentPct: number | null | undefined,
): string {
	if (meanAttainmentPct == null) return "NOT AVAILABLE";
	return meanAttainmentPct >= 70 ? "MET" : "NOT MET";
}

export interface FacultyTermReportProps {
	facultyName: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	summary: {
		cloAttainmentRatePct: number | null;
		meanAttainmentPct: number | null;
		courseCount: number;
		sectionCount: number;
		atRiskStudentsCount: number;
	};
	courses: FacultyTermCourseRow[];
	clos: FacultyTermCloRow[];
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

export function FacultyTermReport(p: FacultyTermReportProps) {
	const hasData = p.courses.length > 0 || p.clos.length > 0;
	return (
		<Document
			author="Obelisk"
			title="Faculty Term Report"
			subject="Faculty CLO attainment for the term"
		>
			<Page size="A4" style={styles.page} wrap>
				<Text style={styles.brand}>Obelisk · Outcome-Based Education</Text>
				<Text style={styles.institution}>
					Jose Maria College Foundation, Inc.
				</Text>
				<Text style={styles.title}>Faculty Term Report</Text>
				<Text style={styles.sub}>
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
						<Text style={styles.kpiLabel}>
							CLO Attainment Rate (% of Assessed Students Meeting CLO Target)
						</Text>
						<Text style={styles.kpiValue}>
							{pct(p.summary.cloAttainmentRatePct)}
						</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>Mean Composite Attainment (%)</Text>
						<Text style={styles.kpiValue}>
							{pct(p.summary.meanAttainmentPct)}
						</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>Courses / Sections</Text>
						<Text style={styles.kpiValue}>
							{p.summary.courseCount} / {p.summary.sectionCount}
						</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>At-Risk Student Count</Text>
						<Text style={styles.kpiValue}>{p.summary.atRiskStudentsCount}</Text>
					</View>
				</View>

				<View style={styles.divider} />

				{!hasData ? (
					<Text style={styles.note}>
						No persisted class-record attainment found for this faculty in the
						selected term. Upload and save a class record for at least one
						assigned section first.
					</Text>
				) : (
					<>
						<View>
							<Text style={styles.sectionTitle}>Courses Taught This Term</Text>
							<View style={styles.table}>
								<View style={styles.tr}>
									<Text style={[styles.th, { width: "30%" }]}>Course</Text>
									<Text style={[styles.th, { width: "20%" }]}>Sections</Text>
									<Text style={[styles.th, { width: "18%" }]}>
										Mean Attainment
									</Text>
									<Text style={[styles.th, { width: "18%" }]}>
										CLO Attainment Rate
									</Text>
									<Text style={[styles.th, { width: "14%" }]}>
										At-Risk Students
									</Text>
								</View>
								{p.courses.map((row) => (
									<View key={row.courseCode} style={styles.tr} wrap={false}>
										<Text style={[styles.td, { width: "30%" }]}>
											{row.courseCode}
											{row.courseTitle ? ` — ${row.courseTitle}` : ""}
										</Text>
										<Text style={[styles.td, { width: "20%" }]}>
											{row.sections.length ? row.sections.join(", ") : "—"}
										</Text>
										<Text style={[styles.td, { width: "18%" }]}>
											{pct(row.meanAttainmentPct)}
										</Text>
										<Text style={[styles.td, { width: "18%" }]}>
											{pct(row.cloAttainmentRatePct)}
										</Text>
										<Text style={[styles.td, { width: "14%" }]}>
											{row.atRiskStudentsCount}
										</Text>
									</View>
								))}
							</View>
						</View>

						<View>
							<Text style={styles.sectionTitle}>
								CLO Attainment Across All Sections
							</Text>
							<View style={styles.table}>
								<View style={styles.tr}>
									<Text style={[styles.th, { width: "16%" }]}>CLO</Text>
									<Text style={[styles.th, { width: "26%" }]}>
										Mean Attainment
									</Text>
									<Text style={[styles.th, { width: "26%" }]}>
										CLO Attainment Rate
									</Text>
									<Text style={[styles.th, { width: "16%" }]}>
										Assessed Records
									</Text>
									<Text style={[styles.th, { width: "16%" }]}>Status</Text>
								</View>
								{p.clos.map((row) => (
									<View key={row.cloCode} style={styles.tr} wrap={false}>
										<Text style={[styles.td, { width: "16%" }]}>
											{row.cloCode}
										</Text>
										<Text style={[styles.td, { width: "26%" }]}>
											{pct(row.meanAttainmentPct)}
										</Text>
										<Text style={[styles.td, { width: "26%" }]}>
											{pct(row.cloAttainmentRatePct)}
										</Text>
										<Text style={[styles.td, { width: "16%" }]}>
											{row.assessedCount}
										</Text>
										<Text style={[styles.td, { width: "16%" }]}>
											{pill(cloStatusFromComposite(row.meanAttainmentPct))}
										</Text>
									</View>
								))}
							</View>
						</View>
					</>
				)}

				{/* NOTE: faculty report — recommendations are always owned by Faculty, whatever role the AI guessed. */}
				<AdvisoryNarrativePdfSection
					narrative={
						p.advisoryNarrative
							? {
									...p.advisoryNarrative,
									recommendations: (
										p.advisoryNarrative.recommendations ?? []
									).map((rec) => ({ ...rec, responsible_role: "Faculty" })),
								}
							: null
					}
				/>

				<View style={styles.footer} wrap={false}>
					<View style={styles.sigRow}>
						<View style={styles.sigBox}>
							<Text>Prepared by (Faculty): {p.facultyName}</Text>
							<Text style={styles.note}>
								{new Date(p.generatedAt ?? Date.now()).toLocaleString()}
							</Text>
						</View>
						<View style={styles.sigBox}>
							<Text>Reviewed / Noted by (Program Chair): </Text>
							<Text style={styles.note}> </Text>
						</View>
					</View>
				</View>
			</Page>
		</Document>
	);
}
