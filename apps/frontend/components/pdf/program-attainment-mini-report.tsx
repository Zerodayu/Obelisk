/** Program Chair Program Attainment Mini-Report — compact 1–2 page PDF. */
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

export interface PloMiniRow {
	ploCode: string;
	ploDescription: string;
	targetAttainmentPct: number;
	attainedPct: number | null;
	achieved: boolean;
	completenessPct: number;
	rule3Met: boolean;
	studentsBelowTargetCount: number;
	mappedClos?: { cloCode: string; meanAttainmentPct: number }[];
}

export interface ProgramAttainmentMiniReportProps {
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	programChairName?: string;
	deanName?: string;
	feed: { sections: number; fed: number };
	summary: {
		averagePct: number | null;
		belowCount: number;
		cloAttainmentRatePct?: number | null;
	};
	plos: PloMiniRow[];
	cohortTrend?: {
		label: string;
		averagePct: number | null;
		trend: string;
		cqiTriggered: boolean;
	}[];
	openCqiCount?: number;
	advisoryNarrative?: MiniReportAdvisoryNarrative | null;
	generatedAt?: string;
}

function pct(value: number | null | undefined): string {
	return value == null ? "—" : `${value.toFixed(1)}%`;
}

function pill(status: string) {
	const h = humanizeStatus(status);
	const isUnassessed = status === "UNASSESSED";
	return (
		<Text
			style={[
				styles.pill,
				{
					backgroundColor: isUnassessed ? "#f1f5f9" : "#eef2ff",
					color: isUnassessed ? "#475569" : "#111",
				},
			]}
		>
			{h.label}
		</Text>
	);
}

export function ProgramAttainmentMiniReport(
	p: ProgramAttainmentMiniReportProps,
) {
	return (
		<Document
			author="Obelisk"
			title="Program Attainment Mini-Report"
			subject="Program PLO attainment"
		>
			<Page size="A4" style={styles.page} wrap>
				<Text style={styles.brand}>Obelisk · Outcome-Based Education</Text>
				<Text style={styles.institution}>
					Jose Maria College Foundation, Inc.
				</Text>
				<Text style={styles.title}>Program Attainment Mini-Report</Text>
				<Text style={styles.sub}>
					{programLabel(p.program.code, p.program.name)} · {p.term.schoolYear}{" "}
					{p.term.semester}
				</Text>

				<View style={styles.kpiRow}>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>
							Program Average PLO Attainment % (7C)
						</Text>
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
						<Text style={styles.kpiLabel}>PLOs Below Target</Text>
						<Text style={styles.kpiValue}>{p.summary.belowCount}</Text>
					</View>
					<View style={styles.kpi}>
						<Text style={styles.kpiLabel}>Section Feed Coverage</Text>
						<Text style={styles.kpiValue}>
							{p.feed.fed} / {p.feed.sections}
						</Text>
					</View>
				</View>

				<View style={styles.divider} />

				<View style={styles.table}>
					<View style={styles.tr}>
						<Text style={[styles.th, { width: "8%" }]}>PLO</Text>
						<Text style={[styles.th, { width: "28%" }]}>
							Outcome Description
						</Text>
						<Text style={[styles.th, { width: "9%" }]}>Target %</Text>
						<Text style={[styles.th, { width: "9%" }]}>Attained %</Text>
						<Text style={[styles.th, { width: "9%" }]}>Status</Text>
						<Text style={[styles.th, { width: "14%" }]}>
							Rule 3 Completeness
						</Text>
						<Text style={[styles.th, { width: "11%" }]}>Students Below</Text>
						<Text style={[styles.th, { width: "12%" }]}>Contributing CLOs</Text>
					</View>
					{p.plos.map((row) => {
						const unassessed = row.attainedPct === null;
						return (
							<View key={row.ploCode} style={styles.tr} wrap={false}>
								<Text style={[styles.td, { width: "8%" }]}>{row.ploCode}</Text>
								<Text style={[styles.td, { width: "28%" }]}>
									{row.ploDescription}
								</Text>
								<Text style={[styles.td, { width: "9%" }]}>
									{pct(row.targetAttainmentPct)}
								</Text>
								<Text style={[styles.td, { width: "9%" }]}>
									{pct(row.attainedPct)}
								</Text>
								<Text style={[styles.td, { width: "9%" }]}>
									{unassessed
										? pill("UNASSESSED")
										: pill(row.achieved ? "MET" : "NOT MET")}
								</Text>
								<Text style={[styles.td, { width: "14%" }]}>
									{unassessed ? (
										pill("UNASSESSED")
									) : (
										<>
											{pct(row.completenessPct)}{" "}
											{pill(row.rule3Met ? "MET" : "NOT MET")}
										</>
									)}
								</Text>
								<Text style={[styles.td, { width: "11%" }]}>
									{unassessed ? "—" : row.studentsBelowTargetCount}
								</Text>
								<Text style={[styles.td, { width: "12%" }]}>
									{(row.mappedClos ?? [])
										.map((c) => `${c.cloCode}:${pct(c.meanAttainmentPct)}`)
										.join(" ") || "—"}
								</Text>
							</View>
						);
					})}
				</View>

				<View wrap={false}>
					<Text style={styles.sectionTitle}>Cohort Trend Snapshot</Text>
					{(p.cohortTrend ?? []).length === 0 ? (
						<Text style={styles.note}>No cohort trend data.</Text>
					) : (
						p.cohortTrend!.map((c, i) => (
							<Text key={i} style={styles.note}>
								• {c.label}: {pct(c.averagePct)} {c.trend}
								{c.cqiTriggered ? " (CQI triggered)" : ""}
							</Text>
						))
					)}
				</View>

				<View wrap={false}>
					<Text style={styles.sectionTitle}>Open CQI Loop Status</Text>
					<Text style={styles.note}>{p.openCqiCount ?? 0} open item(s)</Text>
				</View>

				<AdvisoryNarrativePdfSection narrative={p.advisoryNarrative} />

				<View style={styles.footer} wrap={false}>
					<View style={styles.sigRow}>
						<View style={styles.sigBox}>
							<Text>
								Prepared by (Program Chair): {p.programChairName ?? ""}
							</Text>
							<Text style={styles.note}>
								{new Date(p.generatedAt ?? Date.now()).toLocaleString()}
							</Text>
						</View>
						<View style={styles.sigBox}>
							<Text>Reviewed / Endorsed by (Dean): {p.deanName ?? ""}</Text>
							<Text style={styles.note}> </Text>
						</View>
					</View>
					<Text style={[styles.note, { marginTop: 8 }]}>
						Acknowledged by (AQAU / VPAA):{" "}
					</Text>
				</View>
			</Page>
		</Document>
	);
}
