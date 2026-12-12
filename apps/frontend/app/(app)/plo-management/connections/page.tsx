import { CloPloMatrixPanel } from "@/components/outcomes/clo-plo-matrix-panel";
import { PloManagementNav } from "@/components/outcomes/plo-management-nav";

/**
 * `/plo-management/connections` — CLO × PLO connection matrix for a program.
 *
 * Read-mostly companion to the Curriculum Map's CLO-PLO panel: rows are CLOs
 * grouped by course, columns are PLOs; dean-only via `../layout.tsx`.
 */
export default function CloPloConnectionsPage() {
	return (
		<div className="space-y-6 px-4 lg:px-6">
			<div className="space-y-1">
				<h2 className="text-muted-foreground text-base font-semibold tracking-wide uppercase">
					CLO–PLO Connections
				</h2>
				<p className="text-muted-foreground text-sm">
					See which Program Learning Outcome each Course Learning Outcome maps
					to — weight, I-P-D stage, and coverage gaps at a glance.
				</p>
			</div>
			<PloManagementNav />
			<CloPloMatrixPanel />
		</div>
	);
}
