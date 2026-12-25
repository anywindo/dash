import { Card, CardContent } from "@/components/ui/card";
import { HigSettingsPane } from "@/components/ui/hig-settings";

export default function DashboardLoading() {
  return (
    <HigSettingsPane>
      <div className="space-y-2 pb-1">
        <div className="h-7 w-52 animate-pulse rounded-[8px] bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-[6px] bg-muted/70" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <Card key={idx}>
            <CardContent className="space-y-3 p-5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
              <div className="h-8 w-24 animate-pulse rounded bg-muted" />
              <div className="h-3 w-32 animate-pulse rounded bg-muted/70" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="hig-group divide-y divide-border">
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-4 px-4 py-3.5"
          >
            <div className="space-y-1.5">
              <div className="h-4 w-44 animate-pulse rounded bg-muted" />
              <div className="h-3 w-64 max-w-full animate-pulse rounded bg-muted/70" />
            </div>
            <div className="h-7 w-20 shrink-0 animate-pulse rounded-[8px] bg-muted" />
          </div>
        ))}
      </div>
    </HigSettingsPane>
  );
}
