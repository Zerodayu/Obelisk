"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import {
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import {
	type NavItem,
	type NavSection,
	sidebarNavFor,
	workspaceNav,
} from "@/config/navigation";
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

function FormCollapsible({
	item,
	pathname,
}: {
	item: NavItem;
	pathname: string;
}) {
	const childrenActive = (item.children ?? []).some((child) =>
		isRouteActive(pathname, child.url),
	);
	const parentActive = isRouteActive(pathname, item.url) || childrenActive;

	return (
		<Collapsible.Root defaultOpen={childrenActive}>
			<Collapsible.Trigger className="group/collapsible">
				<SidebarMenuButton tooltip={item.title} isActive={parentActive}>
					{item.icon ? <item.icon /> : null}
					<span>{item.title}</span>
					<ChevronIcon className="ml-auto transition-transform data-open:rotate-90" />
				</SidebarMenuButton>
			</Collapsible.Trigger>
			<Collapsible.Panel>
				<SidebarMenuSub>
					{(item.children ?? []).map((child) => (
						<SidebarMenuSubItem key={child.title}>
							<SidebarMenuSubButton
								isActive={isRouteActive(pathname, child.url)}
								render={<Link href={child.url} aria-label={child.title} />}
							>
								<span>{child.title}</span>
							</SidebarMenuSubButton>
						</SidebarMenuSubItem>
					))}
				</SidebarMenuSub>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

function ChevronIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d="m9 18 6-6-6-6" />
		</svg>
	);
}

/** One sidebar group: a group label over its (flat or nested) nav items. */
function NavSectionGroup({
	section,
	pathname,
}: {
	section: NavSection;
	pathname: string;
}) {
	return (
		<SidebarGroup>
			<SidebarGroupLabel>{section.label}</SidebarGroupLabel>
			<SidebarGroupContent>
				<SidebarMenu>
					{section.items.map((item) => (
						<SidebarMenuItem key={item.title}>
							{item.children && item.children.length > 0 ? (
								<FormCollapsible item={item} pathname={pathname} />
							) : (
								<WorkspaceLink item={item} pathname={pathname} />
							)}
						</SidebarMenuItem>
					))}
				</SidebarMenu>
			</SidebarGroupContent>
		</SidebarGroup>
	);
}

/**
 * Registry-driven sidebar navigation. Renders the workspace destinations,
 * then the role's numbered duty sections (`config/role-duties.ts` — "what
 * this role does, in order"), then whatever forms the role prepares that the
 * duties don't already link to. All of it comes from `sidebarNavFor(role)`
 * in `config/navigation.ts`.
 */
const CORE_URLS_BY_ROLE: Record<ApiUser["role"], readonly string[]> = {
	user: ["/dashboard"],
	faculty: [
		"/dashboard",
		"/forms/clo-raw-data",
		"/clo-management",
		"/submissions",
	],
	program_chair: [
		"/dashboard",
		"/approvals",
		"/all-submissions",
		"/plo-management",
		"/forms/attainment/plo-attainment-summary",
		"/forms/cqi/plo-gap-analysis",
		"/forms/cqi/cqi-action-plan",
	],
	dean: [
		"/dashboard",
		"/approvals",
		"/all-submissions",
		"/forms/attainment/plo-attainment-summary",
		"/reports/cqi-institutional",
		"/forms/cqi/plo-gap-analysis",
		"/forms/cqi/cqi-action-plan",
	],
	aqau: [
		"/dashboard",
		"/approvals",
		"/all-submissions",
		"/reports/cqi-institutional",
		"/forms/cqi/closing-the-loop",
		"/forms/periodic/systemic-gap-report",
	],
	vpaa: [
		"/dashboard",
		"/approvals",
		"/all-submissions",
		"/reports/cqi-institutional",
		"/archives",
	],
	system_admin: [
		"/dashboard",
		"/forms/clo-raw-data",
		"/clo-management",
		"/plo-management",
		"/reports/cqi-institutional",
		"/audit-logs",
	],
};

function splitCoreAndSecondary(
	role: ApiUser["role"],
	workspace: NavItem[],
	catalog: NavSection[],
): {
	coreItems: NavItem[];
	secondaryWorkspace: NavItem[];
	secondaryCatalog: NavSection[];
} {
	const coreOrder = CORE_URLS_BY_ROLE[role] ?? ["/dashboard"];
	const coreSet = new Set(coreOrder);
	const foundByUrl = new Map<string, NavItem>();

	const secondaryWorkspace: NavItem[] = [];
	for (const item of workspace) {
		if (coreSet.has(item.url)) {
			foundByUrl.set(item.url, item);
		} else {
			secondaryWorkspace.push(item);
		}
	}

	const secondaryCatalog: NavSection[] = [];
	for (const section of catalog) {
		const remainingItems: NavItem[] = [];
		for (const item of section.items) {
			const children = item.children ?? [];
			const remainingChildren = children.filter((child) => {
				if (coreSet.has(child.url)) {
					foundByUrl.set(child.url, child);
					return false;
				}
				return true;
			});

			if (coreSet.has(item.url)) {
				foundByUrl.set(item.url, { ...item, children: undefined });
				if (remainingChildren.length > 0) {
					remainingItems.push(...remainingChildren);
				}
			} else if (children.length > 0) {
				if (remainingChildren.length > 0) {
					remainingItems.push({ ...item, children: remainingChildren });
				}
			} else {
				remainingItems.push(item);
			}
		}
		if (remainingItems.length > 0) {
			secondaryCatalog.push({ ...section, items: remainingItems });
		}
	}

	const coreItems = coreOrder
		.map((url) => foundByUrl.get(url))
		.filter((item): item is NavItem => item !== undefined);

	return { coreItems, secondaryWorkspace, secondaryCatalog };
}

export function SidebarNav({ role }: { role: ApiUser["role"] }) {
	const workspace = workspaceNav(role);
	const catalog = sidebarNavFor(role);
	const pathname = usePathname();
	const { coreItems, secondaryWorkspace, secondaryCatalog } =
		splitCoreAndSecondary(role, workspace, catalog);
	const hasSecondary =
		secondaryWorkspace.length > 0 || secondaryCatalog.length > 0;
	const secondaryActive =
		secondaryWorkspace.some((item) => isRouteActive(pathname, item.url)) ||
		secondaryCatalog.some((section) =>
			section.items.some(
				(item) =>
					isRouteActive(pathname, item.url) ||
					(item.children ?? []).some((child) =>
						isRouteActive(pathname, child.url),
					),
			),
		);
	const [secondaryOpen, setSecondaryOpen] = useState(secondaryActive);

	useEffect(() => {
		if (secondaryActive) setSecondaryOpen(true);
	}, [secondaryActive]);

	return (
		<>
			<SidebarGroup>
				<SidebarGroupLabel>Core Workflow</SidebarGroupLabel>
				<SidebarGroupContent>
					<SidebarMenu>
						{coreItems.map((item) => (
							<SidebarMenuItem key={item.url}>
								<WorkspaceLink item={item} pathname={pathname} />
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroupContent>
			</SidebarGroup>

			{hasSecondary ? (
				<SidebarGroup className="pt-0">
					<Collapsible.Root
						open={secondaryOpen}
						onOpenChange={setSecondaryOpen}
					>
						<SidebarMenu>
							<SidebarMenuItem>
								<Collapsible.Trigger
									render={
										<SidebarMenuButton
											tooltip="Additional OBE Forms"
											className="group/collapsible text-muted-foreground hover:text-foreground font-medium"
										/>
									}
								>
									<span>Additional OBE Forms</span>
									<ChevronIcon className="ms-auto transition-transform duration-150 group-data-panel-open/collapsible:rotate-90" />
								</Collapsible.Trigger>
							</SidebarMenuItem>
						</SidebarMenu>
						<Collapsible.Panel>
							{secondaryWorkspace.length > 0 ? (
								<SidebarGroup className="px-0 py-1">
									<SidebarGroupLabel>
										Records &amp; Governance
									</SidebarGroupLabel>
									<SidebarGroupContent>
										<SidebarMenu>
											{secondaryWorkspace.map((item) => (
												<SidebarMenuItem key={item.url}>
													<WorkspaceLink item={item} pathname={pathname} />
												</SidebarMenuItem>
											))}
										</SidebarMenu>
									</SidebarGroupContent>
								</SidebarGroup>
							) : null}
							{secondaryCatalog.map((section) => (
								<NavSectionGroup
									key={`catalog-${section.label}`}
									section={section}
									pathname={pathname}
								/>
							))}
						</Collapsible.Panel>
					</Collapsible.Root>
				</SidebarGroup>
			) : null}
		</>
	);
}
