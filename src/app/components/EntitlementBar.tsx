import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Infinity as InfinityIcon,
  Layers,
  Sparkles,
  Target,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fetchEntitlements } from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface EntitlementBarProps {
  onQuickUpgrade?: () => void;
}

export function EntitlementBar({ onQuickUpgrade }: EntitlementBarProps) {
  const { data } = useQuery({
    queryKey: ["entitlements"],
    queryFn: fetchEntitlements,
    staleTime: 20_000,
  });

  const entitlement = data?.entitlement;
  if (!entitlement) return null;

  return (
    <Card className="rounded-2xl border-primary/20 bg-card shadow-xs">
      <CardContent className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {entitlement.hasAllAccess ? (
            <Badge className="rounded-full">
              <Sparkles data-icon="inline-start" />
              Paket Lengkap All-Access Aktif
            </Badge>
          ) : (
            <Badge variant="outline" className="rounded-full">
              <CheckCircle2 data-icon="inline-start" />
              TO Part 1 Gratis Aktif
            </Badge>
          )}

          {!entitlement.hasAllAccess && (
            <Badge variant="secondary" className="font-mono tabular-nums">
              <Layers data-icon="inline-start" />
              Kuota TO: {entitlement.tryoutQuota}
            </Badge>
          )}

          <Badge variant="secondary" className="font-mono tabular-nums">
            {entitlement.hasAllAccess || entitlement.hasUnlimitedDrilling ? (
              <>
                <InfinityIcon data-icon="inline-start" />
                Drilling Sepuasnya
              </>
            ) : (
              <>
                <Target data-icon="inline-start" />
                Kuota Drilling: {entitlement.drillingQuota}
              </>
            )}
          </Badge>

          {!entitlement.hasAllAccess &&
            entitlement.unlockedPackageIds.length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                · {entitlement.unlockedPackageIds.length} paket berbayar terbuka
              </span>
            )}
        </div>

        {!entitlement.hasAllAccess && (
          <div className="flex items-center gap-2">
            {onQuickUpgrade ? (
              <Button type="button" size="sm" onClick={onQuickUpgrade}>
                <Sparkles data-icon="inline-start" />
                Upgrade All-Access
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline" className="bg-card">
                <Link to="/paket">
                  <Sparkles data-icon="inline-start" />
                  Pilih Paket / Tambah Kuota
                </Link>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
