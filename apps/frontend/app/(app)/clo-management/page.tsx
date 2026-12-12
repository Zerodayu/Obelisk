"use client";

import { useAtomValue } from "jotai";

import { CloVerifyTabs } from "@/components/outcomes/clo-verify-tabs";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";

/**
 * `/clo-management` — Course Learning Outcome management for capture roles
 * (faculty / program_chair / system_admin), split into the same two tabs as the
 * kiosk's "Verify CLOs & Map" step: the CLO list and the CLO→PLO connections.
 * CLOs auto-created from a class-record upload carry a "(no description)"
 * placeholder; faculty add the real statement here.
 */
export default function CloManagementPage() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);

	return (
		<div className="space-y-6 px-4 lg:px-6">
			<div className="space-y-1">
				<h2 className="text-muted-foreground text-base font-semibold tracking-wide uppercase">
					CLO Management
				</h2>
				<p className="text-muted-foreground text-sm">
					Manage Course Learning Outcomes and their PLO connections for your
					program's courses. CLOs created from a class-record upload start with
					no description — add one here.
				</p>
			</div>
			<CloVerifyTabs programId={programId} termId={termId} />
		</div>
	);
}
