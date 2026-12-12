"use client";

import {
	type ColumnDef,
	type PaginationState,
	type SortingState,
	useTable,
} from "@tanstack/react-table";
import Avatar from "boring-avatars";
import { useAtomValue } from "jotai";
import {
	Bot,
	Building2Icon,
	FunnelXIcon,
	ListFilterIcon,
	RefreshCw,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/reui/badge";
import {
	DataGrid,
	DataGridContainer,
	type DataGridFeatures,
	dataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import {
	type Filter,
	type FilterFieldConfig,
	Filters,
} from "@/components/reui/filters";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toastError } from "@/components/ui/toast";
import { IPD_STAGES } from "@/lib/constants/obe";
import { canAccess } from "@/lib/role-access";
import { userAtom } from "@/lib/store/atoms/user";
import {
	type AiRecommendation,
	generateAiRecommendationAction,
	getLatestAiRecommendationAction,
} from "@/server/actions/ai";
import { type AtRiskFlagRow, listAtRiskFlags } from "@/server/actions/at-risk";

/**
 * AI Insights page panel — the sidebar tab replacing the old dashboard
 * drawer. Single column: on top is the latest persisted AI CQI
 * recommendation (`ai_recommendation`, backend `src/v1/ai` → python-server
 * `/analytics/institutional-summary`); below it is the live at-risk table.
 *
 * NOTE: recommendation text is Markdown (LLM output — the python-server's
 * debug stub while `IS_DEBUG_MODE=True`). It is rendered by the minimal
 * converter below into plain HTML elements, styled by the `typeset`
 * classes — no markdown library (see `renderMarkdown`). The "key gaps" and
 * "pedagogical context" blocks are pure computed data stored with the
 * recommendation — the latter carries each section's Bloom's level, I-P-D
 * stage and assessment types.
 *
 * NOTE: the at-risk block is live `GET /atrisk/flags` data as a flat
 * student-breakdown-style DataGrid (Program column + filter, default sort
 * by program) — fetched alongside the recommendation (never stored in it)
 * and rendered only for `viewAiInsights` roles, since it names students.
 */

type PanelState =
	| { phase: "loading" }
	| { phase: "ready"; recommendation: AiRecommendation | null }
	| { phase: "error"; message: string };

/** Live at-risk flags — its own slice so a flags failure never hides the insight. */
type FlagsState =
	| { phase: "idle" }
	| { phase: "ready"; rows: AtRiskFlagRow[] }
	| { phase: "error" };

const STATUS_LABELS: Record<string, string> = {
	pending_review: "Pending review",
	acknowledged: "Acknowledged",
	actioned: "Actioned",
	dismissed: "Dismissed",
};

// NOTE: a busy term carries 100+ alignment rows; the page caps what it
// renders — the stored record keeps every row.
const VISIBLE_ALIGNMENT_ROWS = 50;

/** `i`/`p`/`d` → "Introduction (I)"; null → em dash (never invented). */
function ipdLabel(stage: string | null): string {
	if (!stage) return "—";
	const meta = IPD_STAGES[stage.toLowerCase()];
	return meta ? `${meta.label} (${meta.letter})` : stage.toUpperCase();
}

function scopeLabel(recommendation: AiRecommendation): string | null {
	if (recommendation.period) return recommendation.period.label;
	if (recommendation.term) {
		return `${recommendation.term.schoolYear} ${recommendation.term.semester}`;
	}
	return null;
}

// --- Minimal Markdown → React rendering ------------------------------------
// NOTE: intentionally hand-rolled — no markdown dependency (project decision).
// Covers the subset the python-server's CQI prompt guarantees: `#`–`####`
// headings, paragraphs, `-`/`*` bullets, `1.` ordered lists, `> ` quotes, and
// inline `**bold**` / `*italic*` / `_italic_`. Unknown syntax falls through as
// plain text; `typeset` styles the resulting elements. No raw HTML passes
// through (everything is built as React elements).

type InlineNode = string | { marker: "strong" | "em"; content: string };

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g;

function parseInline(text: string): InlineNode[] {
	return text
		.split(INLINE_PATTERN)
		.filter((part) => part !== "" && part !== undefined)
		.map((part) => {
			if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
				return { marker: "strong" as const, content: part.slice(2, -2) };
			}
			if (
				(part.startsWith("*") && part.endsWith("*")) ||
				(part.startsWith("_") && part.endsWith("_"))
			) {
				if (part.length > 2) {
					return { marker: "em" as const, content: part.slice(1, -1) };
				}
			}
			return part;
		});
}

function renderInline(text: string, keyBase: string): React.ReactNode {
	return parseInline(text).map((node, index) => {
		const key = `${keyBase}-${index}`;
		if (typeof node === "string") return <Fragment key={key}>{node}</Fragment>;
		const content = renderInline(node.content, key);
		if (node.marker === "strong") return <strong key={key}>{content}</strong>;
		return <em key={key}>{content}</em>;
	});
}

export function renderMarkdown(markdown: string): React.ReactNode[] {
	const nodes: React.ReactNode[] = [];
	const lines = markdown.split(/\r?\n/);
	let paragraph: string[] = [];
	let list: { ordered: boolean; items: string[] } | null = null;
	let key = 0;

	const nextKey = () => `md-${key++}`;

	const flushParagraph = () => {
		if (!paragraph.length) return;
		const text = paragraph.join(" ").trim();
		paragraph = [];
		if (!text) return;
		const nodeKey = nextKey();
		nodes.push(<p key={nodeKey}>{renderInline(text, nodeKey)}</p>);
	};

	const flushList = () => {
		if (!list) return;
		const { ordered, items } = list;
		const nodeKey = nextKey();
		const children = items.map((item, index) => {
			const itemKey = `${nodeKey}-${index}`;
			return <li key={itemKey}>{renderInline(item, itemKey)}</li>;
		});
		list = null;
		nodes.push(
			ordered ? (
				<ol key={nodeKey}>{children}</ol>
			) : (
				<ul key={nodeKey}>{children}</ul>
			),
		);
	};

	const flush = () => {
		flushParagraph();
		flushList();
	};

	for (const raw of lines) {
		const line = raw.trim();
		if (!line) {
			flush();
			continue;
		}

		const heading = /^(#{1,4})\s+(.*)$/.exec(line);
		if (heading) {
			flush();
			const nodeKey = nextKey();
			const content = renderInline(heading[2], nodeKey);
			const level = heading[1].length;
			if (level === 1) nodes.push(<h1 key={nodeKey}>{content}</h1>);
			else if (level === 2) nodes.push(<h2 key={nodeKey}>{content}</h2>);
			else nodes.push(<h3 key={nodeKey}>{content}</h3>);
			continue;
		}

		const ordered = /^\d+[.)]\s+(.*)$/.exec(line);
		const bullet = !ordered ? /^[-*+]\s+(.*)$/.exec(line) : null;
		if (ordered || bullet) {
			flushParagraph();
			const isOrdered = Boolean(ordered);
			if (!list || list.ordered !== isOrdered) {
				flushList();
				list = { ordered: isOrdered, items: [] };
			}
			list.items.push((ordered ?? bullet)?.[1] ?? "");
			continue;
		}

		const quote = /^>\s?(.*)$/.exec(line);
		if (quote) {
			flush();
			const nodeKey = nextKey();
			nodes.push(
				<blockquote key={nodeKey}>
					{renderInline(quote[1], nodeKey)}
				</blockquote>,
			);
			continue;
		}

		flushList();
		paragraph.push(line);
	}
	flush();

	return nodes;
}

// --- Panel -----------------------------------------------------------------

export function AiInsightsPanel() {
	const user = useAtomValue(userAtom);
	// NOTE: page + at-risk table gate; the Regenerate button stays narrower.
	const canView = canAccess(user?.role, "viewAiInsights");
	const canGenerate = canAccess(user?.role, "generateAiInsights");

	const [state, setState] = useState<PanelState>({ phase: "loading" });
	const [flags, setFlags] = useState<FlagsState>({ phase: "idle" });
	const [generating, setGenerating] = useState(false);

	const loadFlags = useCallback(async () => {
		const result = await listAtRiskFlags();
		setFlags(
			result.ok ? { phase: "ready", rows: result.data } : { phase: "error" },
		);
	}, []);

	const load = useCallback(async () => {
		setState({ phase: "loading" });
		// NOTE: independent fetch — a flags failure must not hide the insight.
		if (canView) void loadFlags();
		const result = await getLatestAiRecommendationAction();
		if (result.ok) {
			setState({ phase: "ready", recommendation: result.data });
		} else {
			setState({ phase: "error", message: result.error });
		}
	}, [canView, loadFlags]);

	// NOTE: page fetches on mount (the drawer fetched on first open instead).
	useEffect(() => {
		if (canView) void load();
	}, [canView, load]);

	const handleGenerate = useCallback(async () => {
		setGenerating(true);
		const result = await generateAiRecommendationAction();
		setGenerating(false);
		if (result.ok) {
			setState({ phase: "ready", recommendation: result.data });
			return;
		}
		// NOTE: no HTTP status crosses the ActionResult boundary, so the toast
		// dedupes on the flow scope instead of a status code.
		toastError({
			scope: "ai-insights-generate",
			title: "Could not generate AI insights",
			description: result.error,
		});
	}, []);

	// NOTE: after the hooks — dean and below never see the page at all.
	if (!canView) return null;

	return (
		<div className="p-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
						<Bot />
						AI Insights
					</h2>
					<p className="text-muted-foreground text-sm">
						CQI insights generated from your persisted assessment data.
					</p>
				</div>
				{canGenerate && state.phase === "ready" ? (
					<Button
						variant="secondary"
						onClick={handleGenerate}
						disabled={generating}
					>
						<RefreshCw className={generating ? "animate-spin" : undefined} />
						{generating ? "Generating…" : "Regenerate"}
					</Button>
				) : null}
			</div>

			{/* NOTE: single column — recommendation on top, at-risk table below. */}
			<div className="space-y-6">
				<section className="bg-input/40 min-w-0 rounded-xl p-6">
					<div className="typeset typeset-docs w-full">
						{state.phase === "loading" ? <LoadingBlock /> : null}
						{state.phase === "error" ? (
							<ErrorBlock message={state.message} onRetry={load} />
						) : null}
						{state.phase === "ready" ? (
							<ReadyBlock
								recommendation={state.recommendation}
								canGenerate={canGenerate}
								generating={generating}
								onGenerate={handleGenerate}
							/>
						) : null}
					</div>
				</section>
				<section className="bg-input/40 min-w-0 rounded-xl p-6">
					{/* NOTE: independent of the recommendation state — live flags
					    render even while it loads, errors, or is still empty. */}
					<AtRiskBlock flags={flags} />
				</section>
			</div>
		</div>
	);
}

const LoadingBlock = () => (
	<div className="space-y-3" aria-busy="true" aria-live="polite">
		<span className="sr-only">Loading AI insights…</span>
		<Skeleton className="h-5 w-1/3" />
		<Skeleton className="h-4 w-full" />
		<Skeleton className="h-4 w-5/6" />
		<Skeleton className="h-24 w-full" />
		<Skeleton className="h-4 w-2/3" />
	</div>
);

const ErrorBlock = ({
	message,
	onRetry,
}: {
	message: string;
	onRetry: () => Promise<void>;
}) => (
	<div className="not-typeset flex w-full flex-col space-y-4 text-sm">
		<p className="text-muted-foreground self-center">{message}</p>
		<Button variant="secondary" onClick={onRetry}>
			Try again
		</Button>
	</div>
);

const EmptyBlock = ({
	canGenerate,
	generating,
	onGenerate,
}: {
	canGenerate: boolean;
	generating: boolean;
	onGenerate: () => Promise<void>;
}) => (
	<div className="not-typeset space-y-4 text-sm">
		<p className="text-muted-foreground">
			No AI insight has been generated yet.
		</p>
		<p className="text-muted-foreground">
			{canGenerate
				? "Generate one to analyse the persisted class records and surface the critical CLO gaps."
				: "Ask a VPAA or system administrator to generate one."}
		</p>
		{canGenerate ? (
			<Button variant="secondary" onClick={onGenerate} disabled={generating}>
				<RefreshCw className={generating ? "animate-spin" : undefined} />
				{generating ? "Generating…" : "Generate insight"}
			</Button>
		) : null}
	</div>
);

const ReadyBlock = ({
	recommendation,
	canGenerate,
	generating,
	onGenerate,
}: {
	recommendation: AiRecommendation | null;
	canGenerate: boolean;
	generating: boolean;
	onGenerate: () => Promise<void>;
}) => {
	if (!recommendation) {
		return (
			<EmptyBlock
				canGenerate={canGenerate}
				generating={generating}
				onGenerate={onGenerate}
			/>
		);
	}

	const label = scopeLabel(recommendation);
	const gaps = recommendation.worstPerformingClos;
	const alignment = recommendation.alignmentContext;
	const visibleAlignment = alignment.slice(0, VISIBLE_ALIGNMENT_ROWS);

	return (
		<div>
			<div className="not-typeset mb-4 flex flex-wrap items-center gap-2">
				{label ? (
					<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
						{label}
					</span>
				) : null}
				<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
					{STATUS_LABELS[recommendation.status] ?? recommendation.status}
				</span>
				<span className="text-muted-foreground text-xs">
					Generated {new Date(recommendation.generatedAt).toLocaleString()}
				</span>
			</div>

			{renderMarkdown(recommendation.recommendationText)}

			{gaps.length > 0 ? (
				<>
					<h2>Key gaps (computed)</h2>
					{/* NOTE: typeset-scroll keeps wide tables scrolling, not squeezed. */}
					<div className="typeset-scroll">
						<table>
							<thead>
								<tr>
									<th>Level</th>
									<th>Unit</th>
									<th>CLO</th>
									<th>Mean</th>
									<th>Records</th>
								</tr>
							</thead>
							<tbody>
								{gaps.map((gap) => (
									<tr key={`${gap.groupName}-${gap.key}-${gap.cloCode}`}>
										<td>{gap.groupName}</td>
										<td>{gap.key}</td>
										<td>{gap.cloCode}</td>
										<td>{gap.meanAttainmentPct}%</td>
										<td>{gap.recordCount}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			) : null}

			{alignment.length > 0 ? (
				<>
					<h2>Pedagogical context</h2>
					<div className="typeset-scroll">
						<table>
							<thead>
								<tr>
									<th>Course</th>
									<th>Section</th>
									<th>CLO</th>
									<th>Bloom's</th>
									<th>I-P-D</th>
									<th>Assessment evidence</th>
								</tr>
							</thead>
							<tbody>
								{visibleAlignment.map((row) => (
									<tr key={`${row.courseCode}-${row.section}-${row.cloCode}`}>
										<td>{row.courseCode}</td>
										<td>{row.section}</td>
										<td>{row.cloCode}</td>
										<td>{row.bloomsLevel ?? "—"}</td>
										<td>{ipdLabel(row.ipdStage)}</td>
										<td>
											{/* NOTE: older stored rows predate assessmentTypes. */}
											{row.assessmentTypes?.length
												? row.assessmentTypes.join(", ")
												: "—"}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{alignment.length > visibleAlignment.length ? (
						<p>
							<em>
								Showing {visibleAlignment.length} of {alignment.length} aligned
								CLOs — every row is stored with this recommendation.
							</em>
						</p>
					) : null}
				</>
			) : null}

			<p>
				<em>
					AI-generated suggestions — validate against institutional policy
					before acting. Gap figures are computed from persisted attainment data
					(70% institutional floor).
				</em>
			</p>
		</div>
	);
};

// --- At-risk students (live) ------------------------------------------------

/** "IT 101 §1A" — em dash when the flag carries no attainment row. */
function atRiskSectionLabel(row: AtRiskFlagRow): string {
	const section = row.cloAttainment?.classSection;
	return section ? `${section.course.code} §${section.sectionCode}` : "—";
}

/**
 * Live `GET /atrisk/flags` rows as a flat DataGrid — same table family as
 * the student breakdown (`CohortTrackingGrid`): avatar student cell,
 * MET/NOT MET score badge, sorting, pagination, Program filter.
 * Never stored with the recommendation.
 */
const AtRiskBlock = ({ flags }: { flags: FlagsState }) => {
	if (flags.phase === "idle") return null;

	const heading = (
		<h2 className="text-lg font-semibold">At-risk students (by program)</h2>
	);
	if (flags.phase === "error") {
		return (
			<div className="space-y-2">
				{heading}
				<p className="text-muted-foreground text-sm">
					At-risk list unavailable right now — reload the page to retry.
				</p>
			</div>
		);
	}

	const rows = flags.rows;
	if (rows.length === 0) {
		return (
			<div className="space-y-2">
				{heading}
				<p className="text-muted-foreground text-sm">
					No active at-risk flags.
				</p>
			</div>
		);
	}

	return (
		<div className="space-y-4">
			{heading}
			<AtRiskTable rows={rows} />
		</div>
	);
};

// NOTE: only filter is Program (the old grouping key) — mirrors the student
// breakdown's filter bar without its program/term cascade (flags carry no term).
function AtRiskTable({ rows }: { rows: AtRiskFlagRow[] }) {
	const [filters, setFilters] = useState<Filter[]>([]);
	const [pagination, setPagination] = useState<PaginationState>({
		pageIndex: 0,
		pageSize: 10,
	});
	// NOTE: default sort keeps rows grouped by program, then student name.
	const [sorting, setSorting] = useState<SortingState>([
		{ id: "program", desc: false },
		{ id: "student", desc: false },
	]);

	const programs = useMemo(
		() => [...new Set(rows.map((row) => row.student.program.name))].sort(),
		[rows],
	);

	const fields = useMemo<FilterFieldConfig[]>(
		() => [
			{
				group: "Program",
				fields: [
					{
						key: "program",
						label: "Program",
						icon: <Building2Icon />,
						type: "multiselect",
						defaultOperator: "is_any_of",
						options: programs.map((name) => ({ value: name, label: name })),
					},
				],
			},
		],
		[programs],
	);

	const filtered = useMemo(() => {
		const values = filters.find((f) => f.field === "program")?.values ?? [];
		return values.length === 0
			? rows
			: rows.filter((row) => values.includes(row.student.program.name));
	}, [filters, rows]);

	const handleFiltersChange = useCallback((next: Filter[]) => {
		setFilters(next);
		setPagination((prev) => ({ ...prev, pageIndex: 0 }));
	}, []);

	const columns = useMemo<ColumnDef<DataGridFeatures, AtRiskFlagRow>[]>(
		() => [
			{
				accessorFn: (row) => `${row.student.firstName} ${row.student.lastName}`,
				id: "student",
				header: "Student",
				cell: ({ row }) => (
					<div className="flex items-center gap-3">
						<Avatar
							name={`${row.original.student.firstName} ${row.original.student.lastName}`}
							variant="beam"
							size={32}
						/>
						<div className="space-y-px">
							<div className="text-foreground font-medium">
								{row.original.student.firstName} {row.original.student.lastName}
							</div>
							<div className="text-muted-foreground font-mono text-xs">
								{row.original.student.studentNumber || "—"}
							</div>
						</div>
					</div>
				),
				size: 240,
				enableSorting: true,
				enableHiding: false,
			},
			{
				accessorFn: (row) => row.student.program.name,
				id: "program",
				header: "Program",
				cell: ({ row }) => row.original.student.program.name,
				size: 160,
				enableSorting: true,
				enableHiding: false,
			},
			{
				accessorFn: (row) => row.cloAttainment?.clo.code ?? "",
				id: "clo",
				header: "CLO",
				cell: ({ row }) => row.original.cloAttainment?.clo.code ?? "—",
				size: 80,
				enableSorting: true,
				enableHiding: true,
			},
			{
				accessorFn: atRiskSectionLabel,
				id: "section",
				header: "Course §Section",
				cell: ({ row }) => atRiskSectionLabel(row.original),
				size: 150,
				enableSorting: true,
				enableHiding: true,
			},
			{
				// NOTE: compositeScorePct is a Prisma Decimal — it arrives as a
				// string over JSON despite the `number` DTO type, so coerce here.
				accessorFn: (row) => {
					const raw = row.cloAttainment?.compositeScorePct;
					return raw === null || raw === undefined ? null : Number(raw);
				},
				id: "score",
				header: "CLO score",
				cell: ({ row }) => {
					const raw = row.original.cloAttainment?.compositeScorePct;
					const score = raw === null || raw === undefined ? null : Number(raw);
					if (score === null || Number.isNaN(score)) {
						return <span className="text-muted-foreground">—</span>;
					}
					const met = score >= 70;
					return (
						<div className="flex flex-col items-center gap-0.5">
							<Badge variant={met ? "success-outline" : "warning-outline"}>
								{met ? "MET" : "NOT MET"}
							</Badge>
							<span className="text-muted-foreground font-mono text-xs tabular-nums">
								{score.toFixed(1)}%
							</span>
						</div>
					);
				},
				size: 120,
				enableSorting: true,
				enableHiding: true,
			},
			{
				accessorKey: "reason",
				header: "Reason",
				size: 200,
				enableSorting: true,
				enableHiding: true,
			},
			{
				accessorFn: (row) => row.flaggedAt,
				id: "flagged",
				header: "Flagged",
				cell: ({ row }) =>
					new Date(row.original.flaggedAt).toLocaleDateString(),
				size: 110,
				enableSorting: true,
				enableHiding: true,
			},
		],
		[],
	);

	const table = useTable({
		features: dataGridFeatures,
		columns,
		data: filtered,
		pageCount: Math.ceil(filtered.length / pagination.pageSize),
		getRowId: (row: AtRiskFlagRow) => row.id,
		state: { pagination, sorting },
		onPaginationChange: setPagination,
		onSortingChange: setSorting,
	});

	return (
		<div className="space-y-2.5">
			<div className="flex items-start gap-2.5">
				<div className="flex-1">
					<Filters
						filters={filters}
						fields={fields}
						onChange={handleFiltersChange}
						trigger={
							<Button variant="outline">
								<ListFilterIcon />
								Add Filter
							</Button>
						}
					/>
				</div>
				{filters.length > 0 && (
					<Button variant="outline" onClick={() => handleFiltersChange([])}>
						<FunnelXIcon />
						Clear
					</Button>
				)}
			</div>

			<DataGrid
				table={table}
				recordCount={filtered.length}
				tableLayout={{ headerSticky: true }}
				emptyMessage="No at-risk students match the selected program(s)."
			>
				<div className="w-full space-y-2.5">
					<DataGridContainer>
						<DataGridScrollArea className="h-96">
							<DataGridTable />
						</DataGridScrollArea>
					</DataGridContainer>
					<DataGridPagination />
				</div>
			</DataGrid>
		</div>
	);
}
