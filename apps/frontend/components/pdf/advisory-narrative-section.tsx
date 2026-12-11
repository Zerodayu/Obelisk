/** Shared compact Advisory AI Narrative block for Faculty & Program Chair Mini-Report PDFs. */
import { StyleSheet, Text, View } from "@react-pdf/renderer";

export interface MiniReportAdvisoryNarrative {
	summary: string | null;
	recommendations?: {
		problem: string;
		proposed_additions?: string;
		responsible_role?: string;
		timeline?: string | null;
		success_indicator?: string;
	}[];
	possibleContributingFactors?: {
		hypothesis: string;
		rootCauseCategory: string;
	}[];
	generatedAt?: string;
}

const styles = StyleSheet.create({
	box: {
		marginTop: 8,
		border: "1pt solid #bfdbfe",
		backgroundColor: "#eff6ff",
		borderRadius: 4,
		padding: 7,
	},
	headerRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		marginBottom: 4,
	},
	heading: {
		fontSize: 9,
		fontWeight: 700,
		color: "#1e3a8a",
	},
	badge: {
		fontSize: 6.5,
		color: "#92400e",
		backgroundColor: "#fef3c7",
		paddingHorizontal: 4,
		paddingVertical: 1.5,
		borderRadius: 3,
	},
	summary: {
		fontSize: 8,
		color: "#1e293b",
		lineHeight: 1.35,
		marginBottom: 4,
	},
	subLabel: {
		fontSize: 7.5,
		fontWeight: 700,
		color: "#1e3a8a",
		marginTop: 3,
		marginBottom: 2,
	},
	bullet: {
		fontSize: 7.5,
		color: "#334155",
		lineHeight: 1.3,
		marginBottom: 1.5,
	},
	disclaimer: {
		fontSize: 6.5,
		color: "#475569",
		marginTop: 4,
		borderTop: "0.5pt solid #cbd5e1",
		paddingTop: 3,
	},
});

export function AdvisoryNarrativePdfSection({
	narrative,
}: {
	narrative?: MiniReportAdvisoryNarrative | null;
}) {
	if (!narrative) return null;
	const recs = (narrative.recommendations ?? []).slice(0, 3);
	const factors = (narrative.possibleContributingFactors ?? []).slice(0, 2);
	if (!narrative.summary && recs.length === 0 && factors.length === 0) {
		return null;
	}

	return (
		<View style={styles.box} wrap={false}>
			<View style={styles.headerRow}>
				<Text style={styles.heading}>
					Advisory AI Pedagogy &amp; CQI Summary (Human Review Required)
				</Text>
				<Text style={styles.badge}>Advisory Draft</Text>
			</View>

			{narrative.summary ? (
				<Text style={styles.summary}>{narrative.summary}</Text>
			) : null}

			{recs.length > 0 ? (
				<View>
					<Text style={styles.subLabel}>Recommended Actions</Text>
					{recs.map((rec, idx) => (
						<Text key={idx} style={styles.bullet}>
							• {rec.problem}
							{rec.proposed_additions ? `: ${rec.proposed_additions}` : ""}
							{rec.responsible_role ? ` (${rec.responsible_role})` : ""}
						</Text>
					))}
				</View>
			) : null}

			{factors.length > 0 ? (
				<View>
					<Text style={styles.subLabel}>
						Contributing Hypotheses (Requires Instructor / Chair Review)
					</Text>
					{factors.map((factor, idx) => (
						<Text key={idx} style={styles.bullet}>
							• [{factor.rootCauseCategory}] {factor.hypothesis}
						</Text>
					))}
				</View>
			) : null}

			<Text style={styles.disclaimer}>
				Advisory AI output grounded strictly in aggregate outcome statistics
				(zero student PII). Verify before formal CQI approval.
			</Text>
		</View>
	);
}
