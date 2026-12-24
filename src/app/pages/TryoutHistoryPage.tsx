import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  FileCheck2,
  History,
  Play,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  TryoutBriefingDialog,
  type TryoutBriefingPackageInfo,
} from "@/app/components/TryoutBriefingDialog";
import {
  fetchPackages,
  getTryoutModeLabel,
  listAttempts,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type HistoryFilter = "ALL" | "PASSED" | "FAILED" | "IN_PROGRESS";

/**
 * Sub-menu "Histori Tryout" di bawah navigasi Tryout CAT:
 * Merangkum seluruh riwayat pengerjaan, skor TWK/TIU/TKP, status PG,
 * serta tautan ke Hasil Nilai, Pembahasan, dan Analisa 3x SKB.
 */
export function TryoutHistoryPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<HistoryFilter>("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const { data: attempts = [], isLoading } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const [briefingPackage, setBriefingPackage] =
    useState<TryoutBriefingPackageInfo | null>(null);

  const { data: packages = [] } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const kpis = useMemo(() => {
    const submitted = attempts.filter((a) => a.status !== "IN_PROGRESS");
    const passed = submitted.filter((a) => a.isPassedPg).length;
    const highest =
      submitted.length > 0
        ? Math.max(...submitted.map((a) => a.totalScore))
        : 0;
    const average =
      submitted.length > 0
        ? Math.round(
            submitted.reduce((acc, a) => acc + a.totalScore, 0) /
              submitted.length
          )
        : 0;
    return {
      total: attempts.length,
      submittedCount: submitted.length,
      passed,
      highest,
      average,
    };
  }, [attempts]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return attempts.filter((a) => {
      if (statusFilter === "PASSED" && (a.status === "IN_PROGRESS" || !a.isPassedPg)) {
        return false;
      }
      if (statusFilter === "FAILED" && (a.status === "IN_PROGRESS" || a.isPassedPg)) {
        return false;
      }
      if (statusFilter === "IN_PROGRESS" && a.status !== "IN_PROGRESS") {
        return false;
      }
      if (q && !a.packageTitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [attempts, statusFilter, searchTerm]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              <History data-icon="inline-start" />
              Rekam Jejak CAT SKD
            </Badge>
            <Badge variant="secondary" className="tabular-nums">
              {kpis.submittedCount} Sesi Selesai
            </Badge>
          </div>
          <h2 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
            Histori Pengerjaan Tryout CAT
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Tinjau kembali nilai TWK, TIU, TKP, status Passing Grade, dan buka
            langsung pembahasan soal maupun analisis hasil belajar.
          </p>
        </div>

        <Button asChild className="shrink-0">
          <Link to="/tryout">
            Lihat Paket Soal
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>

      {/* 4-Cell KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-sm lg:grid-cols-4">
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Riwayat Sesi
          </span>
          <span className="font-mono text-2xl font-extrabold tabular-nums">
            {kpis.total}
          </span>
          <span className="text-xs text-muted-foreground">
            {kpis.submittedCount} selesai dikumpulkan
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Lulus Passing Grade
          </span>
          <span className="font-mono text-2xl font-extrabold text-success tabular-nums">
            {kpis.passed}x
          </span>
          <span className="text-xs text-muted-foreground">
            Dari {kpis.submittedCount} percobaan selesai
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Skor Tertinggi
          </span>
          <span className="font-mono text-2xl font-extrabold text-primary tabular-nums">
            {kpis.highest}
          </span>
          <span className="text-xs text-muted-foreground">Maksimal 550 poin</span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Rata-Rata Skor SKD
          </span>
          <span className="font-mono text-2xl font-extrabold tabular-nums">
            {kpis.average}
          </span>
          <span className="text-xs text-muted-foreground">
            Akumulasi seluruh sesi selesai
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as HistoryFilter)}
            className="w-full md:w-auto"
          >
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:inline-flex sm:w-auto">
              <TabsTrigger value="ALL">Semua</TabsTrigger>
              <TabsTrigger value="PASSED">Lulus PG</TabsTrigger>
              <TabsTrigger value="FAILED">Belum PG</TabsTrigger>
              <TabsTrigger value="IN_PROGRESS">Sedang Berjalan</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="w-full md:w-72">
            <InputGroup className="h-10">
              <InputGroupAddon align="inline-start">
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari judul paket tryout…"
                aria-label="Cari riwayat tryout"
                autoComplete="off"
                spellCheck={false}
              />
              {searchTerm && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearchTerm("")}
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>
        </CardContent>
      </Card>

      {/* History List / Table */}
      <Card className="min-w-0 rounded-2xl shadow-sm">
        <CardHeader className="border-b pb-4">
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <Award className="text-primary" />
            Daftar Pengerjaan Tryout ({filtered.length})
          </CardTitle>
          <CardDescription>
            Pilih <strong>Hasil</strong> untuk ringkasan nilai subtes,{" "}
            <strong>Pembahasan</strong> untuk menelaah tiap nomor, atau{" "}
            <strong>Analisa</strong> untuk melihat Analisis Hasil Belajar.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4">
          {filtered.length === 0 ? (
            <Empty className="min-h-64 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History />
                </EmptyMedia>
                <EmptyTitle>Belum ada histori di filter ini</EmptyTitle>
                <EmptyDescription>
                  Kerjakan salah satu paket Tryout CAT 110 soal atau ubah filter
                  status untuk melihat riwayat sebelumnya.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild>
                  <Link to="/tryout">Buka Paket Soal Tryout</Link>
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Tabel histori pengerjaan tryout CAT"
              className="overflow-x-auto rounded-xl border"
            >
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead scope="col">Paket Tryout &amp; Waktu</TableHead>
                    <TableHead scope="col" className="text-center">
                      TWK / TIU / TKP
                    </TableHead>
                    <TableHead scope="col" className="text-center">
                      Total Skor
                    </TableHead>
                    <TableHead scope="col">Status</TableHead>
                    <TableHead scope="col" className="text-right">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex min-w-[210px] flex-col gap-1 py-0.5">
                          <span className="font-semibold text-foreground">
                            {item.packageTitle}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                            <span>{getTryoutModeLabel(item.mode)}</span>
                            <span>·</span>
                            <span>
                              {item.submittedAt
                                ? new Date(item.submittedAt).toLocaleString(
                                    "id-ID"
                                  )
                                : `Dimulai ${new Date(item.startedAt).toLocaleString("id-ID")}`}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-center font-mono text-xs tabular-nums">
                        {item.status === "IN_PROGRESS" ? (
                          <span className="text-muted-foreground">
                            {item.answeredCount} dijawab
                          </span>
                        ) : (
                          <span>
                            {item.scoreTwk} · {item.scoreTiu} · {item.scoreTkp}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-center font-mono text-base font-extrabold tabular-nums">
                        {item.status === "IN_PROGRESS"
                          ? "—"
                          : `${item.totalScore} / 550`}
                      </TableCell>

                      <TableCell>
                        <Badge
                          className={cn(
                            item.status === "IN_PROGRESS"
                              ? "bg-warning text-warning-foreground"
                              : item.isPassedPg
                                ? "bg-success text-success-foreground"
                                : "bg-destructive text-destructive-foreground"
                          )}
                        >
                          {item.status === "IN_PROGRESS"
                            ? "Sedang Berjalan"
                            : item.isPassedPg
                              ? "Lulus PG"
                              : "Belum PG"}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right">
                        {item.status === "IN_PROGRESS" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              const pkg = packages.find(
                                (p) => p.id === item.packageId
                              );
                              setBriefingPackage({
                                id: item.packageId,
                                code: pkg?.code,
                                title: pkg?.title ?? item.packageTitle,
                                totalQuestions: pkg?.totalQuestions ?? 110,
                                twkCount: pkg?.twkCount ?? 30,
                                tiuCount: pkg?.tiuCount ?? 35,
                                tkpCount: pkg?.tkpCount ?? 45,
                              });
                            }}
                          >
                            <Play data-icon="inline-start" />
                            Lanjutkan
                          </Button>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button asChild variant="outline" size="sm">
                              <Link
                                to={`/tryout/hasil/${item.packageId}/${item.id}`}
                              >
                                <FileCheck2 data-icon="inline-start" />
                                Hasil
                              </Link>
                            </Button>
                            <Button asChild size="sm">
                              <Link to={`/tryout/pembahasan/${item.id}`}>
                                <BookOpen data-icon="inline-start" />
                                Pembahasan
                              </Link>
                            </Button>
                            <Button
                              asChild
                              variant="outline"
                              size="icon-sm"
                              aria-label={`Analisis Hasil Belajar ${item.packageTitle}`}
                            >
                              <Link to={`/analisa/${item.id}`}>
                                <BarChart3 />
                              </Link>
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <TryoutBriefingDialog
        open={Boolean(briefingPackage)}
        onOpenChange={(open) => {
          if (!open) setBriefingPackage(null);
        }}
        packageInfo={briefingPackage}
        modeLabel="Lanjutkan"
        onConfirm={() => {
          if (!briefingPackage) return;
          navigate(`/tryout/${briefingPackage.id}`, {
            state: { confirmedBriefing: true },
          });
        }}
      />
    </div>
  );
}
