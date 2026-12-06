"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { useAtomValue } from "jotai";
import { ChevronDown, History } from "lucide-react";

import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";
import { uploadsHistoryDataAtom } from "@/lib/store/atoms/ingest";

/**
 * Collapsed-by-default secondary panel tucking Upload History and section charts
 * below the 3-step Class Record Upload wizard.
 */
export function UploadHistoryCollapsible({
	children,
}: {
	children: React.ReactNode;
}) {
	const allHistory = useAtomValue(uploadsHistoryDataAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const count = classSectionId
		? allHistory.filter((row) => row.classSectionId === classSectionId).length
		: allHistory.length;

	return (
		<Collapsible.Root
			defaultOpen={false}
			className="bg-card group/history rounded-2xl border border-border shadow-xs"
		>
			<Collapsible.Trigger className="hover:bg-accent/50 flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-left transition-colors">
				<div className="flex flex-wrap items-center gap-2.5">
					<History
						className="text-primary size-4 shrink-0"
						aria-hidden="true"
					/>
					<span className="text-foreground text-sm font-semibold">
						Upload History &amp; Class Analytics
					</span>
					<span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
						{count} {count === 1 ? "record" : "records"}
					</span>
				</div>
				<div className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs font-medium">
					<span className="group-data-panel-open/history:hidden">Show</span>
					<span className="hidden group-data-panel-open/history:inline">
						Hide
					</span>
					<ChevronDown
						className="size-4 transition-transform duration-150 group-data-panel-open/history:rotate-180"
						aria-hidden="true"
					/>
				</div>
			</Collapsible.Trigger>
			<Collapsible.Panel className="space-y-6 border-t border-border p-5">
				{children}
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}
