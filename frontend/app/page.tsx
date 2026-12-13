import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-page">
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <Loader2 className="w-5 h-5 animate-spin text-brand" />
            <span>Loading Taxis...</span>
          </div>
        </div>
      }
    >
      <DashboardShell />
    </Suspense>
  );
}
