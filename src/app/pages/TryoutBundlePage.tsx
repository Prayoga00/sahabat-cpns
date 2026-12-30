import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Layers,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import { TryoutPartCard } from "@/app/components/TryoutPartCard";
import {
  fetchEntitlements,
  fetchPackages,
  fetchProfile,
  fetchRegulations,
  listAttempts,
  SEED_TRYOUT_BUNDLES,
} from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Halaman Detail Seri Bundling (Level 2):
 * Menampilkan daftar Part (Part 1-3, Part 4-9, atau Part 10-21) pada seri bundling
 * beserta progres kelulusan dan akses langsung mulai/ulangi simulasi CAT.
 */
export function TryoutBundlePage() {
  const { bundleId } = useParams<{ bundleId: string }>();
  const [searchTerm, setSearchTerm] = useState("");

  const { data: packages = [], isLoading: pkgLoading } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const { data: entitlementsData } = useQuery({
    queryKey: ["entitlements"],
    queryFn: fetchEntitlements,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const bundle = useMemo(() => {
    if (!bundleId) return SEED_TRYOUT_BUNDLES[0]!;
    return (
      SEED_TRYOUT_BUNDLES.find(
        (b) =>
          b.slug.toLowerCase() === bundleId.toLowerCase() ||
          b.id.toLowerCase() === bundleId.toLowerCase()
      ) ?? SEED_TRYOUT_BUNDLES[0]!
    );
  }, [bundleId]);

  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === (profile?.selectedTrack ?? "UMUM")
  );
  const durationMinutes = activeReg?.durationMinutes ?? 100;

  const bundlePackages = useMemo(
    () =>
      packages
        .filter((p) => p.bundleId === bundle.id)
        .sort((a, b) => (a.partNumber ?? 0) - (b.partNumber ?? 0)),
    [packages, bundle.id]
  );

  const filteredParts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return bundlePackages;
    return bundlePackages.filter((pkg) =>
      `${pkg.title} ${pkg.code} ${pkg.description}`.toLowerCase().includes(q)
    );
  }, [bundlePackages, searchTerm]);

  const completedCount = useMemo(() => {
    const ids = new Set(bundlePackages.map((p) => p.id));
    const doneIds = new Set(
      attempts
        .filter((a) => a.status !== "IN_PROGRESS" && ids.has(a.packageId))
        .map((a) => a.packageId)
    );
    return doneIds.size;
  }, [bundlePackages, attempts]);

  const progressPercent =
    bundlePackages.length > 0
      ? Math.round((completedCount / bundlePackages.length) * 100)
      : 0;

  if (pkgLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/tryout">
            <ArrowLeft data-icon="inline-start" />
            Kembali ke Semua Seri
          </Link>
        </Button>

        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/analisa">
            <BarChart3 data-icon="inline-start" />
            Analisis Hasil Belajar
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>

      {/* Bundle Series Header Card */}
      <EntitlementBar />

      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-welcome-surface flex flex-col justify-between gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="flex max-w-2xl flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{bundle.partRangeLabel}</Badge>
              <Badge variant="outline" className="bg-card font-mono">
                {bundle.code}
              </Badge>
              <Badge variant="secondary" className="tabular-nums">
                {bundle.totalPackages} Paket · {bundle.totalPackages * 110} Soal
              </Badge>
            </div>

            <h2 className="font-heading text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              Daftar Paket {bundle.title}
            </h2>

            <p className="text-sm leading-relaxed text-muted-foreground">
              {bundle.description}
            </p>

            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <BookOpen className="size-3.5 shrink-0 text-primary" />
              <span>{bundle.scheduleNote}</span>
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2.5 rounded-2xl border bg-card/90 p-4 shadow-xs lg:w-72">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted-foreground">
                Progres Seri Bundling
              </span>
              <span className="font-mono font-bold text-foreground tabular-nums">
                {completedCount} / {bundlePackages.length} Part
              </span>
            </div>
            <Progress value={progressPercent} className="h-2" />
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>{progressPercent}% selesai dikerjakan</span>
              <span>Durasi {durationMinutes} mnt</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Search & Count */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Layers className="size-4 text-primary" />
              Daftar Paket Simulasi ({filteredParts.length} dari{" "}
              {bundlePackages.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Setiap paket berdurasi {durationMinutes} menit (
              {activeReg?.label ?? "Umum"}) dan menguji 110 soal SKD utuh
              seluruh tipe TWK (30), TIU (35), dan TKP (45).
            </CardDescription>
          </div>

          <div className="w-full sm:w-72">
            <InputGroup className="h-10">
              <InputGroupAddon align="inline-start">
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nomor part atau paket…"
                aria-label="Cari part dalam seri bundling"
                autoComplete="off"
                spellCheck={false}
              />
            </InputGroup>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {filteredParts.length === 0 ? (
            <Empty className="min-h-48 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Layers />
                </EmptyMedia>
                <EmptyTitle>Part tidak ditemukan</EmptyTitle>
                <EmptyDescription>
                  Ubah kata kunci pencarian untuk melihat seluruh part dalam{" "}
                  {bundle.shortTitle}.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredParts.map((pkg) => {
                const inProgress = attempts.find(
                  (a) => a.packageId === pkg.id && a.status === "IN_PROGRESS"
                );
                const lastDone = attempts.find(
                  (a) => a.packageId === pkg.id && a.status !== "IN_PROGRESS"
                );
                return (
                  <TryoutPartCard
                    key={pkg.id}
                    pkg={pkg}
                    inProgress={inProgress}
                    lastDone={lastDone}
                    durationMinutes={durationMinutes}
                    compact
                    entitlement={entitlementsData?.entitlement}
                  />
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
