"use client";

import { usePathname } from "next/navigation";

import { AcademicContextStatus } from "@/components/layout/academic-context-status";
import { ModeToggle } from "@/components/layout/mode-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { titleForPathname } from "@/config/navigation";

export function SiteHeader() {
	const pathname = usePathname();
	const title = titleForPathname(pathname);

	return (
		<header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-all ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
			<div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
				<SidebarTrigger className="-ml-1" />
				<Separator
					orientation="vertical"
					className="mx-2 h-4 data-vertical:self-auto"
				/>
				<h1 className="text-base font-medium">{title}</h1>
				<AcademicContextStatus />
				<div className="ml-auto">
					<ModeToggle />
				</div>
			</div>
		</header>
	);
}
