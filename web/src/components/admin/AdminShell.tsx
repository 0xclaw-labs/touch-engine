"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EcoTopNav } from "@/components/eco-nav/EcoTopNav";
import { useLaunchTargets } from "@/components/eco-nav/use-launch-resolver";
import { useAppSwitch } from "@/components/eco-nav/use-app-switch";
import type { EcoNavModel } from "@/lib/eco-nav/model";
import { commitTenantSwitch } from "@/lib/eco-nav/touch-shell";
import type { MembershipScope } from "@/lib/workspace-tenant";
import { EcoNavShellProvider } from "@/components/v2/UnifiedTouchShell";
import { AdminSidebar } from "./AdminSidebar";

export function AdminShell({
  children,
  nickname,
  sessionRole,
  tenantId = "",
  onLogout,
  onTenantChange,
  scopes,
  todoCount = 0,
}: {
  children: ReactNode;
  nickname: string;
  sessionRole: string;
  tenantId?: string;
  onLogout: () => void;
  onTenantChange: (tenantId: string) => void;
  scopes?: MembershipScope[];
  todoCount?: number;
}) {
  const [model, setModel] = useState<EcoNavModel | null>(null);
  const resolveLaunchTarget = useLaunchTargets();
  const { switchApp } = useAppSwitch(tenantId);

  useEffect(() => {
    let alive = true;
    fetch("/api/eco-nav")
      .then(async (res) => {
        if (!res.ok) throw new Error("eco-nav");
        return (await res.json()) as EcoNavModel;
      })
      .then((next) => {
        if (alive) setModel(next);
      })
      .catch(() => {
        // HUI-2628: a failed nav authority must not invent a brand/tenant.
        if (alive) setModel(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (scopes) {
    const body = (
      <>
        {model ? (
          <EcoTopNav
            model={model}
            nickname={nickname}
            sessionRole={sessionRole}
            resolveLaunchTarget={resolveLaunchTarget}
            onSwitchApp={switchApp}
            onLogout={onLogout}
            onTenantChange={(tenantId) => {
              const committed = commitTenantSwitch(model?.provenance ?? "", tenantId);
              if (committed) onTenantChange(committed);
            }}
          />
        ) : null}
        {children}
      </>
    );
    return (
      <AdminSidebar
        scopes={scopes}
        currentTenantId={tenantId}
        todoCount={todoCount}
        onTenantChange={onTenantChange}
      >
        {body}
      </AdminSidebar>
    );
  }

  return (
    <EcoNavShellProvider
      value={{
        model,
        nickname,
        onLogout,
        onTenantChange,
        resolveLaunchTarget,
        onSwitchApp: switchApp,
      }}
    >
      {children}
    </EcoNavShellProvider>
  );
}
