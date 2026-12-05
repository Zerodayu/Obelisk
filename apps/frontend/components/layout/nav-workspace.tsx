"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@/components/ui/sidebar";
import { type NavItem, kioskSidebarNavFor } from "@/config/navigation";
import type { ApiUser } from "@/lib/api-client";

function isRouteActive(pathname: string, url?: string): boolean {
	if (!url) return false;
	return pathname === url || pathname.startsWith(`${url}/`);
}

function WorkspaceLink({
	item,
	pathname,
}: {
	item: NavItem;
	pathname: string;
}) {
	return (
		<SidebarMenuButton
			tooltip={item.title}
			isActive={isRouteActive(pathname, item.url)}
			render={
				item.url ? <Link href={item.url} aria-label={item.title} /> : undefined
			}
		>
			{item.icon ? <item.icon /> : null}
			<span>{item.title}</span>
		</SidebarMenuButton>
	);
}

/**
 * Clean role-specific Kiosk sidebar navigation (`kioskSidebarNavFor(role)` in
 * `config/navigation.ts`). Specialized forms live inside each Kiosk's
 * collapsed evidence drawer and remain directly accessible by route.
 */
export function SidebarNav({ role }: { role: ApiUser["role"] }) {
	const items = kioskSidebarNavFor(role);
	const pathname = usePathname();

	return (
		<SidebarGroup>
			<SidebarGroupLabel>Workspace</SidebarGroupLabel>
			<SidebarGroupContent>
				<SidebarMenu>
					{items.map((item) => (
						<SidebarMenuItem key={item.url}>
							<WorkspaceLink item={item} pathname={pathname} />
						</SidebarMenuItem>
					))}
				</SidebarMenu>
			</SidebarGroupContent>
		</SidebarGroup>
	);
}
