"use client";

import { AppActionBar } from "@/components/layout/app-action-bar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { SiteHeader } from "@/components/layout/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { ApiUser } from "@/lib/api-client";

/**
 * Shared authenticated shell. Renders the role-aware sidebar + header around
 * `children`. Used by `(app)/layout.tsx` so every authenticated page shares it.
 * `departmentLabel` is the signed-in user's department name (resolved in the
 * layout) — the sidebar prints it before the role.
 */
export function AppShell({
	user,
	departmentLabel,
	children,
}: {
	user: ApiUser;
	departmentLabel?: string;
	children: React.ReactNode;
}) {
	return (
		<SidebarProvider
			style={
				{
					"--sidebar-width": "calc(var(--spacing) * 72)",
					"--header-height": "calc(var(--spacing) * 12)",
				} as React.CSSProperties
			}
		>
			<AppSidebar
				user={user}
				departmentLabel={departmentLabel}
				variant="inset"
			/>
			<SidebarInset>
				<SiteHeader />
				<div className="flex flex-1 flex-col">
					<div className="@container/main flex flex-1 flex-col gap-2">
						{/* NOTE: pb-28 keeps the last content clear of the fixed bottom action bar. */}
						<div className="flex flex-col gap-4 pt-4 pb-28 md:gap-6 md:pt-6">
							{children}
						</div>
					</div>
				</div>
				<AppActionBar />
			</SidebarInset>
		</SidebarProvider>
	);
}
