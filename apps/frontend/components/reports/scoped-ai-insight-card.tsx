"use client";

import { useAtom } from "jotai";
import { AlertTriangleIcon, ShieldCheckIcon, SparklesIcon } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast, toastError } from "@/components/ui/toast";
import { scopedNarrativeCacheAtom } from "@/lib/store/atoms/scoped-narrative";
import {
	generateScopedNarrative,
	type ScopedNarrativeResponse,
} from "@/server/actions/reports";

export interface ScopedAiInsightCardProps {
	cacheKey: string;
	title?: string;
	scopeDescription: string;
	disabled?: boolean;
	/** Builds the exact scoped payload args (allows lazy courseId/instructorId resolution). */
	resolveRequest: () => Promise<{
		termId: string;
		programId?: string;
		courseId?: string;
		classSectionId?: string;
		instructorId?: string;
	} | null>;
}

export function ScopedAiInsightCard({
	cacheKey,
	title = "Advisory AI Pedagogy & CQI Insight",
	scopeDescription,
	disabled = false,
	resolveRequest,
}: ScopedAiInsightCardProps) {
	const checkboxId = useId();
	const [cache, setCache] = useAtom(scopedNarrativeCacheAtom);
	const [generating, setGenerating] = useState(false);

	const entry = cache[cacheKey];
	const result: ScopedNarrativeResponse | undefined = entry?.result;
	const includeInPdf = entry?.includeInPdf ?? false;
	const narrative = result?.status === "ok" ? result.narrative : null;

	const handleGenerate = async () => {
		if (generating || disabled) return;
		setGenerating(true);
		try {
			const req = await resolveRequest();
			if (!req || !req.termId.trim()) {
				toastError({
					title: "Context required",
					description:
						"Select an active term and section or program before generating AI insight.",
					scope: "reports:scoped-narrative",
				});
				return;
			}
			const res = await generateScopedNarrative(req);
			if (!res.ok) {
				toastError({
					title: "AI insight failed",
					description: res.error,
					scope: "reports:scoped-narrative",
				});
				return;
			}

			setCache((prev) => ({
				...prev,
				[cacheKey]: {
					result: res.data,
					includeInPdf: res.data.status === "ok" ? true : false,
				},
			}));

			if (res.data.status === "ok") {
				toast.success({
					title: "Advisory AI insight generated",
					description: `Scoped to ${res.data.scopeLabel}.`,
				});
			} else {
				toast.warning({
					title: "AI insight unavailable",
					description:
						res.data.error ??
						res.data.reason ??
						"Advisory AI narrative could not be validated for this data.",
				});
			}
		} finally {
			setGenerating(false);
		}
	};

	const handleToggleIncludeInPdf = (checked: boolean) => {
		if (!entry) return;
		setCache((prev) => ({
			...prev,
			[cacheKey]: {
				...entry,
				includeInPdf: checked,
			},
		}));
	};

	return (
		<section className="border-border bg-card space-y-3 rounded-xl border p-4 shadow-xs">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<h4 className="text-foreground flex items-center gap-1.5 text-sm font-semibold">
							<SparklesIcon className="text-primary size-4" />
							{title}
						</h4>
						<Badge variant="warning-light" size="sm">
							Human Review Required
						</Badge>
					</div>
					<p className="text-muted-foreground flex items-center gap-1.5 text-xs">
						<ShieldCheckIcon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
						<span>{scopeDescription}</span>
					</p>
				</div>

				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={disabled || generating}
					onClick={() => void handleGenerate()}
				>
					<SparklesIcon className="mr-1.5 size-3.5" />
					{generating
						? "Generating Insight…"
						: narrative
							? "Regenerate AI Pedagogy / CQI Insight"
							: "Generate AI Pedagogy / CQI Insight"}
				</Button>
			</div>

			{narrative ? (
				<div className="space-y-3 border-t pt-3">
					<label
						htmlFor={checkboxId}
						className="flex cursor-pointer items-center gap-2 text-xs font-medium select-none"
					>
						<Checkbox
							id={checkboxId}
							checked={includeInPdf}
							onCheckedChange={(next) =>
								handleToggleIncludeInPdf(Boolean(next))
							}
						/>
						<span className="text-foreground">
							Include Advisory AI Pedagogy &amp; CQI Summary in exported
							Mini-Report PDF
						</span>
					</label>

					<div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 text-xs dark:border-blue-900 dark:bg-blue-950/30">
						{narrative.summary ? (
							<p className="text-foreground leading-relaxed">
								{narrative.summary}
							</p>
						) : null}

						{narrative.recommendations.length > 0 ? (
							<div className="space-y-1">
								<p className="font-semibold text-blue-950 dark:text-blue-200">
									Recommended Actions
								</p>
								<ul className="text-muted-foreground list-disc space-y-1 pl-4">
									{narrative.recommendations.slice(0, 3).map((rec, idx) => (
										<li key={idx}>
											<span className="text-foreground font-medium">
												{rec.problem}:
											</span>{" "}
											{rec.proposed_additions}{" "}
											<span className="text-muted-foreground">
												({rec.responsible_role})
											</span>
										</li>
									))}
								</ul>
							</div>
						) : null}

						{narrative.factors.length > 0 ? (
							<div className="space-y-1">
								<p className="font-semibold text-blue-950 dark:text-blue-200">
									Possible Contributing Factors (Hypothesis)
								</p>
								<ul className="text-muted-foreground list-disc space-y-1 pl-4">
									{narrative.factors.slice(0, 2).map((factor, idx) => (
										<li key={idx}>
											<span className="text-foreground font-medium">
												[{factor.rootCauseCategory}]
											</span>{" "}
											{factor.hypothesis}
										</li>
									))}
								</ul>
							</div>
						) : null}

						{narrative.dataLimitations.length > 0 ? (
							<p className="text-muted-foreground border-t border-blue-200/70 pt-2 dark:border-blue-900">
								Limitations: {narrative.dataLimitations.join(" · ")}
							</p>
						) : null}
					</div>
				</div>
			) : result && result.status !== "ok" ? (
				<div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
					<AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
					<div>
						<p className="font-semibold">
							Advisory AI narrative unavailable ({result.status})
						</p>
						<p className="mt-0.5 opacity-90">
							{result.error ??
								result.reason ??
								"Your deterministic attainment summary and PDF export still work normally."}
						</p>
					</div>
				</div>
			) : null}
		</section>
	);
}
