import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Eye,
  GraduationCap,
  MapPin,
  Pin,
  PinOff,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  fetchFormations,
  fetchPinnedFormations,
  fetchProfile,
  pinFormation,
  unpinFormation,
} from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type {
  EducationLevel,
  FormationNeedType,
  FormationRecord,
  InstitutionType,
} from "@/types/domain";

const EDU_LABELS: Record<EducationLevel, string> = {
  SMA_SMK: "SMA / SMK",
  D3: "D-III",
  D4_S1: "S-1 / D-IV",
  S2: "S-2",
};

const NEED_LABELS: Record<FormationNeedType, string> = {
  UMUM: "Umum",
  CUMLAUDE: "Cum Laude",
  DIASPORA: "Diaspora",
  DISABILITAS: "Disabilitas",
  PUTRA_PAPUA: "Putra Papua",
};

const INST_LABELS: Record<InstitutionType, string> = {
  KEMENTERIAN: "Kementerian",
  LEMBAGA: "Lembaga Non-Kementerian",
  PEMDA_PROV: "Pemprov",
  PEMDA_KAB_KOTA: "Pemkab / Pemkot",
};

const quotaChartConfig = {
  quota: {
    label: "Kuota Kursi",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

function formatSalaryMillions(min: number, max: number): string {
  const fMin = (min / 1_000_000).toFixed(1).replace(".0", "");
  const fMax = (max / 1_000_000).toFixed(1).replace(".0", "");
  return `Rp ${fMin}–${fMax} jt`;
}

export function FormationsPage() {
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState("");
  const [eduFilter, setEduFilter] = useState<EducationLevel | "ALL">("ALL");
  const [instTypeFilter, setInstTypeFilter] = useState<InstitutionType | "ALL">(
    "ALL"
  );
  const [needFilter, setNeedFilter] = useState<FormationNeedType | "ALL">(
    "ALL"
  );
  const [sortBy, setSortBy] = useState<
    "tightening_asc" | "tightening_desc" | "quota_desc" | "salary_desc"
  >("tightening_asc");
  const [detailFormation, setDetailFormation] =
    useState<FormationRecord | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const { data: formationsRes, isLoading } = useQuery({
    queryKey: [
      "formations",
      searchText,
      eduFilter,
      instTypeFilter,
      needFilter,
      sortBy,
    ],
    queryFn: () =>
      fetchFormations({
        institution: searchText.trim() || undefined,
        edu: eduFilter === "ALL" ? undefined : eduFilter,
        institutionType:
          instTypeFilter === "ALL" ? undefined : instTypeFilter,
        type: needFilter === "ALL" ? undefined : needFilter,
        sortBy,
        limit: 50,
      }),
  });

  const { data: pinnedRes } = useQuery({
    queryKey: ["pinned-formations"],
    queryFn: fetchPinnedFormations,
  });

  const pinMutation = useMutation({
    mutationFn: pinFormation,
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["pinned-formations"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success(
        vars.isPrimary
          ? "Disematkan sebagai Formasi Utama"
          : "Ditambahkan ke Formasi Pembanding",
        {
          description:
            "Simulasi peringkat 3x kuota SKB pada Analytics otomatis diperbarui.",
        }
      );
    },
    onError: () => {
      toast.error("Batas pin formasi tercapai", {
        description: "Maksimal 1 Utama dan 2 Pembanding yang dapat disematkan.",
      });
    },
  });

  const unpinMutation = useMutation({
    mutationFn: unpinFormation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pinned-formations"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast("Formasi dilepas dari daftar pin");
    },
  });

  const pinnedMap = useMemo(() => {
    const map = new Map<
      string,
      { isPrimary: boolean; slotOrder: 1 | 2 | 3 }
    >();
    for (const item of pinnedRes?.pinned ?? []) {
      map.set(item.formation.id, {
        isPrimary: item.isPrimary,
        slotOrder: item.slotOrder,
      });
    }
    return map;
  }, [pinnedRes]);

  const items = formationsRes?.items ?? [];
  const pinnedList = pinnedRes?.pinned ?? [];

  const formationMetrics = useMemo(() => {
    const totalQuota = items.reduce((acc, f) => acc + f.quota, 0);
    const loosest =
      items.length > 0
        ? Math.min(...items.map((f) => f.tighteningRatio))
        : 0;
    const chartData = [...items]
      .sort((a, b) => b.quota - a.quota)
      .slice(0, 6)
      .map((f) => ({
        shortName: `${f.institutionCode} · ${
          f.positionName.length > 15
            ? `${f.positionName.slice(0, 14)}…`
            : f.positionName
        }`,
        quota: f.quota,
      }));
    return { totalQuota, loosest, chartData };
  }, [items]);

  const columns = useMemo<ColumnDef<FormationRecord>[]>(
    () => [
      {
        id: "position",
        header: "Jabatan & Instansi",
        cell: ({ row }) => {
          const f = row.original;
          const pin = pinnedMap.get(f.id);
          return (
            <div className="flex min-w-[230px] flex-col gap-1 py-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-foreground">
                  {f.positionName}
                </span>
                {pin && (
                  <Badge variant={pin.isPrimary ? "default" : "secondary"}>
                    {pin.isPrimary ? "Utama" : "Pembanding"}
                  </Badge>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                {f.institutionName} · {f.placementLocation}
              </span>
              <span className="text-xs text-muted-foreground">
                {EDU_LABELS[f.educationLevel]} ·{" "}
                {f.majors.slice(0, 2).join(", ")}
                {f.majors.length > 2 ? ` +${f.majors.length - 2}` : ""}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "needType",
        header: "Jalur",
        cell: ({ row }) => (
          <Badge variant="outline">{NEED_LABELS[row.original.needType]}</Badge>
        ),
      },
      {
        accessorKey: "quota",
        header: "Kuota / Pelamar",
        cell: ({ row }) => (
          <div className="tabular-nums text-xs">
            <div className="font-semibold text-foreground">
              {row.original.quota} formasi
            </div>
            <div className="text-muted-foreground">
              {row.original.estimatedApplicants.toLocaleString("id-ID")} pelamar
            </div>
          </div>
        ),
      },
      {
        accessorKey: "tighteningRatio",
        header: "Rasio Keketatan",
        cell: ({ row }) => {
          const ratio = row.original.tighteningRatio;
          const badgeVariant =
            ratio >= 55
              ? "destructive"
              : ratio <= 25
              ? "default"
              : "secondary";
          return (
            <Badge
              variant={badgeVariant}
              className={cn(
                "font-mono tabular-nums",
                ratio <= 25 && "bg-success text-success-foreground"
              )}
            >
              1 : {ratio}
            </Badge>
          );
        },
      },
      {
        accessorKey: "salaryMax",
        header: "Estimasi Gaji",
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-foreground">
            {formatSalaryMillions(
              row.original.salaryMin,
              row.original.salaryMax
            )}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Aksi",
        cell: ({ row }) => {
          const f = row.original;
          const pin = pinnedMap.get(f.id);
          return (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9"
                onClick={() => setDetailFormation(f)}
              >
                <Eye data-icon="inline-start" />
                Detail
              </Button>
              {pin ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-9"
                  disabled={unpinMutation.isPending}
                  onClick={() => unpinMutation.mutate(f.id)}
                >
                  <PinOff data-icon="inline-start" />
                  Lepas
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-9"
                  disabled={pinMutation.isPending}
                  onClick={() =>
                    pinMutation.mutate({ formationId: f.id, isPrimary: false })
                  }
                >
                  <Pin data-icon="inline-start" />
                  Pin
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [pinnedMap, pinMutation, unpinMutation]
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">SSCASN 2026 Ready</Badge>
            <Badge variant="secondary">Rasio Keketatan &amp; 3x Kuota SKB</Badge>
          </div>
          <h2 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
            Direktori &amp; Perbandingan Formasi CPNS 2026
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Filter formasi menurut kualifikasi jurusan, instansi pusat/daerah,
            estimasi rasio pelamar per kursi, lalu pin hingga{" "}
            <strong className="font-medium text-foreground">
              1 Utama + 2 Pembanding
            </strong>
            .
          </p>
        </div>

        <Button asChild className="min-h-10 shrink-0 rounded-xl font-bold">
          <Link to="/analisa">
            <BarChart3 data-icon="inline-start" />
            Lihat Simulasi 3x SKB
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>

      {/* 4-Cell KPI Summary Strip (Educat /formasi pattern) */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-sm lg:grid-cols-4">
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Formasi Tersaring
          </span>
          <span className="font-mono text-2xl font-extrabold tabular-nums">
            {items.length}
          </span>
          <span className="text-xs text-muted-foreground">
            Unit kebutuhan aktif 2026
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Kuota Kursi
          </span>
          <span className="font-mono text-2xl font-extrabold text-primary tabular-nums">
            {formationMetrics.totalQuota}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            Kapasitas 3x SKB: {formationMetrics.totalQuota * 3}
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Keketatan Terlonggar
          </span>
          <span className="font-mono text-2xl font-extrabold text-success tabular-nums">
            {formationMetrics.loosest ? `1 : ${formationMetrics.loosest}` : "—"}
          </span>
          <span className="text-xs text-muted-foreground">
            Estimasi rasio terendah
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Target Di-Pin
          </span>
          <span className="font-mono text-2xl font-extrabold tabular-nums">
            {pinnedList.length} / 3
          </span>
          <span className="text-xs text-muted-foreground">
            1 Utama + maks 2 Pembanding
          </span>
        </div>
      </div>

      {/* Top Quota Distribution Horizontal Bar Chart */}
      {formationMetrics.chartData.length > 0 && (
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">
              Distribusi Kuota Terbesar Formasi CPNS 2026
            </CardTitle>
            <CardDescription className="text-xs">
              Perbandingan jumlah formasi tersedia untuk menyusun strategi 3x
              kuota SKB.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={quotaChartConfig}
              className="h-[210px] w-full"
            >
              <BarChart
                data={formationMetrics.chartData}
                layout="vertical"
                margin={{ left: 8, right: 20 }}
              >
                <CartesianGrid horizontal={false} />
                <XAxis type="number" hide />
                <YAxis
                  dataKey="shortName"
                  type="category"
                  tickLine={false}
                  axisLine={false}
                  width={220}
                  tick={{ fontSize: 11 }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar
                  dataKey="quota"
                  fill="var(--color-quota)"
                  radius={[0, 6, 6, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      )}

      {/* Pinned Comparison Summary Strip */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Pin className="text-primary" />
                Formasi Target Tersimpan ({pinnedList.length} / 3 Slot)
              </CardTitle>
              <CardDescription className="text-xs">
                Slot Formasi Utama &amp; Pembanding dipakai oleh Dashboard
                Analisa untuk menghitung peluang lolos 3x kuota SKB.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pinnedList.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada formasi yang di-pin. Klik tombol{" "}
              <strong>Pin</strong> atau <strong>Detail</strong> pada tabel di
              bawah untuk memilih formasi target Anda.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {pinnedList.map((entry) => (
                <div
                  key={entry.formation.id}
                  className={cn(
                    "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5",
                    entry.isPrimary && "border-primary/50 bg-accent/25"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <Badge
                        variant={entry.isPrimary ? "default" : "secondary"}
                        className="w-fit"
                      >
                        {entry.isPrimary
                          ? "Slot 1 · Utama"
                          : `Slot ${entry.slotOrder} · Pembanding`}
                      </Badge>
                      <div className="font-medium text-sm leading-snug">
                        {entry.formation.positionName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {entry.formation.institutionName}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t pt-2 text-xs tabular-nums">
                    <span className="text-muted-foreground">
                      Kuota {entry.formation.quota} · Rasio 1 :{" "}
                      {entry.formation.tighteningRatio}
                    </span>
                    <div className="flex items-center gap-1">
                      {!entry.isPrimary && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            pinMutation.mutate({
                              formationId: entry.formation.id,
                              isPrimary: true,
                            })
                          }
                        >
                          Jadikan Utama
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Lepas pin ${entry.formation.positionName}`}
                        onClick={() =>
                          unpinMutation.mutate(entry.formation.id)
                        }
                      >
                        <X />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 pt-4">
          <div className="grid gap-3 md:grid-cols-[1.5fr_repeat(4,1fr)]">
            <InputGroup className="h-10">
              <InputGroupAddon align="inline-start">
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari instansi, jabatan, jurusan, atau lokasi…"
                aria-label="Cari formasi CPNS"
                autoComplete="off"
                spellCheck={false}
              />
              {searchText && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setSearchText("")}
                    aria-label="Hapus pencarian"
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <Select
              value={eduFilter}
              onValueChange={(v) => setEduFilter(v as EducationLevel | "ALL")}
            >
              <SelectTrigger className="w-full" aria-label="Filter pendidikan">
                <SelectValue placeholder="Pendidikan" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">Semua Pendidikan</SelectItem>
                  <SelectItem value="SMA_SMK">SMA / SMK</SelectItem>
                  <SelectItem value="D3">Diploma III</SelectItem>
                  <SelectItem value="D4_S1">S-1 / D-IV</SelectItem>
                  <SelectItem value="S2">S-2</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={instTypeFilter}
              onValueChange={(v) =>
                setInstTypeFilter(v as InstitutionType | "ALL")
              }
            >
              <SelectTrigger className="w-full" aria-label="Filter jenis instansi">
                <SelectValue placeholder="Jenis Instansi" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">Semua Instansi</SelectItem>
                  <SelectItem value="KEMENTERIAN">Kementerian</SelectItem>
                  <SelectItem value="LEMBAGA">Lembaga</SelectItem>
                  <SelectItem value="PEMDA_PROV">Pemprov</SelectItem>
                  <SelectItem value="PEMDA_KAB_KOTA">Pemkab/Pemkot</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={needFilter}
              onValueChange={(v) =>
                setNeedFilter(v as FormationNeedType | "ALL")
              }
            >
              <SelectTrigger className="w-full" aria-label="Filter jalur kebutuhan">
                <SelectValue placeholder="Jalur Kebutuhan" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">Semua Kebutuhan</SelectItem>
                  <SelectItem value="UMUM">Umum</SelectItem>
                  <SelectItem value="CUMLAUDE">Cum Laude</SelectItem>
                  <SelectItem value="DIASPORA">Diaspora</SelectItem>
                  <SelectItem value="DISABILITAS">Disabilitas</SelectItem>
                  <SelectItem value="PUTRA_PAPUA">Putra Papua</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={sortBy}
              onValueChange={(v) =>
                setSortBy(
                  v as
                    | "tightening_asc"
                    | "tightening_desc"
                    | "quota_desc"
                    | "salary_desc"
                )
              }
            >
              <SelectTrigger className="w-full" aria-label="Urutkan formasi">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="tightening_asc">
                    Peluang Paling Longgar
                  </SelectItem>
                  <SelectItem value="tightening_desc">
                    Keketatan Tertinggi
                  </SelectItem>
                  <SelectItem value="quota_desc">Kuota Terbanyak</SelectItem>
                  <SelectItem value="salary_desc">Gaji Tertinggi</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {profile?.major && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Jurusan profil Anda:{" "}
                <strong className="text-foreground">{profile.major}</strong>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setSearchText(profile.major ?? "")}
                >
                  <Sparkles data-icon="inline-start" />
                  Cocokkan Jurusan Saya
                </Button>
                {(searchText ||
                  eduFilter !== "ALL" ||
                  instTypeFilter !== "ALL" ||
                  needFilter !== "ALL") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setSearchText("");
                      setEduFilter("ALL");
                      setInstTypeFilter("ALL");
                      setNeedFilter("ALL");
                    }}
                  >
                    Reset Filter
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Results Table */}
      {items.length === 0 ? (
        <Empty className="min-h-72 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2 />
            </EmptyMedia>
            <EmptyTitle>Formasi tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Coba perluas filter pendidikan, jenis instansi, atau kata kunci
              jurusan Anda.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchText("");
                setEduFilter("ALL");
                setInstTypeFilter("ALL");
                setNeedFilter("ALL");
              }}
            >
              Tampilkan Semua Formasi
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Daftar Formasi Cocok ({items.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Rasio keketatan 1 : N menunjukkan estimasi jumlah pesaing per 1
              kursi kelulusan akhir.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0 sm:px-6">
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="formations-table-caption"
              className="w-full overflow-x-auto"
            >
              <Table>
                <caption id="formations-table-caption" className="sr-only">
                  Daftar formasi CPNS 2026 lengkap dengan kuota, rasio
                  keketatan, estimasi gaji, dan aksi pin perbandingan.
                </caption>
                <TableHeader>
                  {table.getHeaderGroups().map((hg) => (
                    <TableRow key={hg.id}>
                      {hg.headers.map((header) => (
                        <TableHead key={header.id} scope="col">
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground">
            Menampilkan {items.length} dari {formationsRes?.pagination.totalItems ?? items.length}{" "}
            formasi terverifikasi untuk tahun anggaran 2026.
          </CardFooter>
        </Card>
      )}

      {/* Detail Sheet */}
      <Sheet
        open={Boolean(detailFormation)}
        onOpenChange={(open) => !open && setDetailFormation(null)}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {detailFormation && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <Badge variant="outline">
                    {INST_LABELS[detailFormation.institutionType]}
                  </Badge>
                  <Badge variant="secondary">
                    {NEED_LABELS[detailFormation.needType]}
                  </Badge>
                </div>
                <SheetTitle className="mt-1 text-xl">
                  {detailFormation.positionName}
                </SheetTitle>
                <SheetDescription>
                  {detailFormation.institutionName} · {detailFormation.workUnit}
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-col gap-5 px-4 pb-6">
                <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Users className="size-3.5" />
                      Kuota / Estimasi Pelamar
                    </div>
                    <div className="mt-1 font-heading text-lg font-semibold">
                      {detailFormation.quota} /{" "}
                      {detailFormation.estimatedApplicants}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Award className="size-3.5" />
                      Kapasitas 3x SKB
                    </div>
                    <div className="mt-1 font-heading text-lg font-semibold">
                      Top {detailFormation.quota * 3} (1 :{" "}
                      {detailFormation.tighteningRatio})
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="size-4 text-primary shrink-0" />
                    <span>
                      Penempatan: {detailFormation.placementLocation},{" "}
                      {detailFormation.province}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <GraduationCap className="size-4 text-primary shrink-0" />
                    <span>
                      {EDU_LABELS[detailFormation.educationLevel]} ·{" "}
                      {detailFormation.majors.join(", ")}
                    </span>
                  </div>
                </div>

                <Separator />

                <div>
                  <h4 className="font-heading text-sm font-semibold">
                    Uraian Tugas Jabatan
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {detailFormation.jobDescription}
                  </p>
                </div>

                <div>
                  <h4 className="font-heading text-sm font-semibold">
                    Persyaratan Khusus &amp; Rentang Gaji
                  </h4>
                  <p className="mt-1 font-mono text-sm font-semibold text-foreground tabular-nums">
                    {formatSalaryMillions(
                      detailFormation.salaryMin,
                      detailFormation.salaryMax
                    )}{" "}
                    / bulan
                  </p>
                  <ul className="mt-2 flex flex-col gap-1.5 text-xs text-muted-foreground">
                    {detailFormation.specialRequirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-primary" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <SheetFooter className="border-t pt-4">
                <div className="flex w-full flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    className="min-h-10 flex-1"
                    disabled={pinMutation.isPending}
                    onClick={() => {
                      pinMutation.mutate({
                        formationId: detailFormation.id,
                        isPrimary: true,
                      });
                      setDetailFormation(null);
                    }}
                  >
                    <Pin data-icon="inline-start" />
                    Pin Formasi Utama
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-10 flex-1"
                    disabled={pinMutation.isPending}
                    onClick={() => {
                      pinMutation.mutate({
                        formationId: detailFormation.id,
                        isPrimary: false,
                      });
                      setDetailFormation(null);
                    }}
                  >
                    Jadikan Pembanding
                  </Button>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
