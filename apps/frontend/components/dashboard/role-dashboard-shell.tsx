"use client";

import { AiSuggestionsDrawer } from "@/components/dashboard/ai-suggestions-drawer";
import { ExportPdfMenu } from "@/components/dashboard/export-pdf-menu";

/**
 * Shared presentational shell for role dashboards. Renders a scoped header
 * (title + the unit the role operates within) and a responsive stat-card row.
 *
 * Stat cards are placeholders awaiting backend rollup endpoints
 * (`rollups`/`dashboard` modules); each receives raw props today so wiring is a
 * drop-in later. Backend remains the source of truth — the client only shapes
 * the display and pass-through scope filters.
 */

export interface StatCard {
	label: string;
	value: string;
	hint?: string;
	tone?: "default" | "warn" | "danger" | "ok";
}

const toneClasses: Record<NonNullable<StatCard["tone"]>, string> = {
	default: "bg-card",
	warn: "bg-card border-amber-500/40",
	danger: "bg-card border-red-500/50",
	ok: "bg-card border-emerald-500/40",
};

export function DashboardShell({
	title,
	scopeLabel,
	description,
	stats,
	children,
}: {
	title: string;
	scopeLabel?: string;
	description?: string;
	stats?: StatCard[];
	children?: React.ReactNode;
}) {
	return (
		<div className="bg-background flex min-h-full flex-col gap-6 px-4 py-6 lg:px-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex min-w-0 flex-col gap-1 break-words">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
						{scopeLabel ? (
							<span className="border-border bg-muted text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium">
								{scopeLabel}
							</span>
						) : null}
					</div>
					{description ? (
						<p className="text-muted-foreground text-sm">{description}</p>
					) : null}
				</div>

				<div className="flex items-center gap-2">
					<ExportPdfMenu />
					<AiSuggestionsDrawer />
				</div>
			</div>

			{stats && stats.length > 0 ? (
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{stats.map((stat) => (
						<div
							key={stat.label}
							className={`min-w-0 rounded-xl border p-4 break-words shadow-sm ${toneClasses[stat.tone ?? "default"]}`}
						>
							<p className="text-muted-foreground min-w-0 text-xs break-words">
								{stat.label}
							</p>
							<p className="mt-1 min-w-0 text-2xl font-semibold break-words tabular-nums">
								{stat.value}
							</p>
							{stat.hint ? (
								<p className="text-muted-foreground mt-1 min-w-0 text-xs break-words">
									{stat.hint}
								</p>
							) : null}
						</div>
					))}
				</div>
			) : null}

			{children}
		</div>
	);
}

/** Placeholder block explaining that data is server-wired but not yet available. */
export function PendingSection({ label }: { label: string }) {
	return (
		<section className="bg-muted/40 rounded-xl border border-dashed p-8 text-center">
			<p className="text-sm font-medium">{label}</p>
			<p className="text-muted-foreground mt-1 text-xs">
				Wired to the backend API client; renders once the rollup endpoint lands.
			</p>
		</section>
	);
}
