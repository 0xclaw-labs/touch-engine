"use client";

import type { ReactNode } from "react";
import { UnifiedTouchShell } from "@/components/v2/UnifiedTouchShell";
import { SERVICE_DESK_HREF, SERVICE_DESK_LABEL } from "@/lib/work/service-desk";
import {
  isNavAllowedForRole,
  type WorkNavItem,
} from "@/lib/work/workbench-shell";
import type { MembershipScope } from "@/lib/workspace-tenant";

const LINKS: readonly WorkNavItem[] = [
  { href: "/", label: "今日门店" },
  { href: "/work/stores", label: "首页与活动" },
];

const MORE_LINKS: readonly WorkNavItem[] = [
  { href: "/work/campaigns", label: "推广活动" },
  { href: "/work/materials", label: "内容中心" },
  { href: "/work/analytics", label: "经营结果" },
  { href: "/agency", label: "代理工作台", roles: ["agent"] },
  { href: "/work/leads", label: "线索" },
  { href: "/work/rewards", label: "权益与团购" },
  { href: "/work/touchpoints", label: "跨店入口批量管理", roles: ["org_owner", "store_manager", "agent"] },
  { href: "/work/billing", label: "账单", roles: ["org_owner", "agent"] },
  { href: "/work/settings", label: "团队、权限与代理协作", roles: ["org_owner", "store_manager", "agent"] },
];

export function WorkFrame({
  children,
  tenantName,
  serviceDesk,
  role,
  tenantId = "",
  options,
  onSwitchTenant,
}: {
  children: ReactNode;
  tenantName?: string;
  serviceDesk?: boolean;
  role?: string;
  tenantId?: string;
  options?: MembershipScope[];
  onSwitchTenant?: (tenantId: string) => void;
}) {
  // HUI-2222：核销台入口是登记制能力（FEATURE_SERVICE_DESK + 核销角色），
  // 关不渲染；on 时复用统一侧栏入口直达。
  const links = serviceDesk ? [...LINKS, { href: SERVICE_DESK_HREF, label: SERVICE_DESK_LABEL }] : LINKS;
  const moreLinks = MORE_LINKS.filter((item) => isNavAllowedForRole(item.roles, role));

  return (
    <UnifiedTouchShell
      tenantName={tenantName || "当前组织"}
      serviceDesk={serviceDesk}
      role={role}
      tenantId={tenantId}
      options={options}
      onSwitchTenant={onSwitchTenant}
      primaryItemsOverride={links}
      secondaryItemsOverride={moreLinks}
    >
      {children}
    </UnifiedTouchShell>
  );
}
