import type { ReactNode } from "react";
import { useAuth } from "../../auth/AuthContext";
import type { Role } from "../../types";

/** Renders children normally for roles that may edit; for everyone else the whole
 * section is shown read-only (a disabled fieldset disables every input and button
 * inside it) with a short notice. The database enforces the same rule via RLS. */
export function ReadOnlyGate({ canWrite, children }: { canWrite: (roles: Role[]) => boolean; children: ReactNode }) {
  const { user } = useAuth();
  if (user && canWrite(user.roles)) return <>{children}</>;
  return (
    <div>
      <p role="note" className="mb-2 rounded-2xl border border-ink/10 bg-ink/[0.03] px-3 py-2 text-xs text-ink-soft/70">
        View only — your role can see this data but not change it.
      </p>
      <fieldset disabled className="m-0 min-w-0 border-0 p-0 opacity-90">
        {children}
      </fieldset>
    </div>
  );
}
