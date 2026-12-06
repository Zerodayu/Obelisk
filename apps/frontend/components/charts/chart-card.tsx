/**
 * Presentational wrapper for a chart block. Renders a titled card that keeps
 * the EvilCharts canvas inside a defined (client-sized) height, mirroring the
 * stat-card styling used across the dashboards.
 */
export function ChartCard({
	title,
	description,
	children,
	className = "h-72",
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<section className="bg-card flex min-w-0 flex-col rounded-xl border p-4 shadow-sm">
			<div className="mb-3 flex min-w-0 flex-col gap-1">
				<h3 className="text-sm font-semibold tracking-tight break-words">
					{title}
				</h3>
				{description ? (
					<p className="text-muted-foreground text-xs break-words">
						{description}
					</p>
				) : null}
			</div>
			<div className={`min-h-0 min-w-0 ${className}`}>{children}</div>
		</section>
	);
}
