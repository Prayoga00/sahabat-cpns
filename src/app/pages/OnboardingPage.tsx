import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  fetchProfile,
  fetchRegulations,
  updateProfileTrack,
} from "@/app/lib/api-client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { ApplicantTrack, EducationLevel } from "@/types/domain";

const EDUCATION_OPTIONS: Array<{ value: EducationLevel; label: string }> = [
  { value: "SMA_SMK", label: "SMA / SMK Sederajat" },
  { value: "D3", label: "Diploma III (D-III)" },
  { value: "D4_S1", label: "Sarjana (S-1) / Diploma IV (D-IV)" },
  { value: "S2", label: "Magister (S-2) / Profesi" },
];

export function OnboardingPage() {
  const queryClient = useQueryClient();

  const { data: regulationsData, isLoading: regLoading } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const { data: profileData, isLoading: profileLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const [selectedTrack, setSelectedTrack] = useState<ApplicantTrack>("UMUM");
  const [educationLevel, setEducationLevel] =
    useState<EducationLevel>("D4_S1");
  const [major, setMajor] = useState("S-1 Teknik Informatika");
  const [majorTouched, setMajorTouched] = useState(false);

  useEffect(() => {
    if (profileData) {
      setSelectedTrack(profileData.selectedTrack);
      if (profileData.educationLevel) {
        setEducationLevel(profileData.educationLevel);
      }
      if (profileData.major) {
        setMajor(profileData.major);
      }
    }
  }, [profileData]);

  const majorError =
    majorTouched && major.trim().length > 0 && major.trim().length < 2
      ? "Masukkan minimal 2 karakter nama program studi."
      : null;

  const saveMutation = useMutation({
    mutationFn: updateProfileTrack,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["regulations"] });
      toast.success("Kalibrasi jalur seleksi disimpan", {
        description: `${res.appliedRegulation.label} · Durasi ${res.appliedRegulation.durationMinutes} menit aktif untuk Tryout CAT.`,
      });
    },
    onError: () => {
      toast.error("Gagal menyimpan kalibrasi jalur", {
        description: "Silakan periksa kembali isian Anda lalu coba ulang.",
      });
    },
  });

  const regulations = regulationsData?.regulations ?? [];
  const activeReg =
    regulations.find((r) => r.track === selectedTrack) ?? regulations[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMajorTouched(true);
    if (major.trim().length > 0 && major.trim().length < 2) {
      return;
    }
    saveMutation.mutate({
      selectedTrack,
      educationLevel,
      major: major.trim() || undefined,
    });
  };

  if (regLoading || profileLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">KepmenPAN-RB 2026</Badge>
          <Badge variant="secondary">Kalibrasi Jalur &amp; Passing Grade</Badge>
        </div>
        <h2 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
          Sesuaikan Jalur Seleksi &amp; Ambang Batas SKD
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
          Setiap jalur kebutuhan CPNS memiliki durasi CAT dan passing grade subtes
          yang berbeda. Pilih jalur Anda agar timer Tryout CAT 110 soal dan analisa
          kelulusan otomatis terkalibrasi.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]"
      >
        <div className="flex flex-col gap-6">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle>1. Pilih Jalur Kebutuhan Pelamar</CardTitle>
              <CardDescription>
                Jalur Disabilitas Sensorik Netra otomatis mendapat waktu CAT 130 menit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldSet>
                <FieldLegend variant="label" className="sr-only">
                  Jalur Seleksi CPNS 2026
                </FieldLegend>
                <RadioGroup
                  value={selectedTrack}
                  onValueChange={(value) =>
                    setSelectedTrack(value as ApplicantTrack)
                  }
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {regulations.map((reg) => {
                    const isNetra = reg.track === "DISABILITY_NETRA";
                    return (
                      <FieldLabel
                        key={reg.track}
                        htmlFor={`track-${reg.track}`}
                        className="cursor-pointer rounded-xl border bg-card p-3.5 transition-colors hover:bg-muted/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/45"
                      >
                        <Field orientation="horizontal">
                          <FieldContent className="gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <FieldTitle className="text-sm font-semibold">
                                {reg.label}
                              </FieldTitle>
                              <Badge
                                variant={isNetra ? "default" : "secondary"}
                                className="tabular-nums"
                              >
                                <Clock data-icon="inline-start" />
                                {reg.durationMinutes} mnt
                              </Badge>
                            </div>
                            <FieldDescription className="text-xs leading-relaxed">
                              {reg.description}
                            </FieldDescription>
                            <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground tabular-nums">
                              <span>TWK: {reg.pgTwk ?? "—"}</span>
                              <span>·</span>
                              <span>TIU: {reg.pgTiu ?? "—"}</span>
                              <span>·</span>
                              <span>TKP: {reg.pgTkp ?? "—"}</span>
                              {reg.pgTotalMin !== null && (
                                <>
                                  <span>·</span>
                                  <span className="font-medium text-foreground">
                                    Total min {reg.pgTotalMin}
                                  </span>
                                </>
                              )}
                            </div>
                          </FieldContent>
                          <RadioGroupItem
                            value={reg.track}
                            id={`track-${reg.track}`}
                          />
                        </Field>
                      </FieldLabel>
                    );
                  })}
                </RadioGroup>
              </FieldSet>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle>2. Kualifikasi Pendidikan &amp; Jurusan</CardTitle>
              <CardDescription>
                Membantu menyaring formasi CPNS 2026 yang relevan di direktori.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="edu-level">Jenjang Pendidikan</FieldLabel>
                  <Select
                    value={educationLevel}
                    onValueChange={(val) =>
                      setEducationLevel(val as EducationLevel)
                    }
                  >
                    <SelectTrigger id="edu-level" className="w-full">
                      <SelectValue placeholder="Pilih jenjang" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {EDUCATION_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field data-invalid={Boolean(majorError)}>
                  <FieldLabel htmlFor="major-input">
                    Program Studi / Jurusan
                  </FieldLabel>
                  <Input
                    id="major-input"
                    name="major"
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    onBlur={() => setMajorTouched(true)}
                    placeholder="Contoh: S-1 Teknik Informatika"
                    autoComplete="off"
                    aria-invalid={Boolean(majorError)}
                    className="min-h-10"
                  />
                  {majorError ? (
                    <FieldError>{majorError}</FieldError>
                  ) : (
                    <FieldDescription>
                      Digunakan sebagai filter bawaan pencocokan formasi.
                    </FieldDescription>
                  )}
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Perubahan langsung diterapkan ke sesi Tryout CAT berikutnya.
              </p>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="min-h-10"
              >
                {saveMutation.isPending ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Menyimpan…
                  </>
                ) : (
                  <>
                    <CheckCircle2 data-icon="inline-start" />
                    Simpan Kalibrasi Jalur
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">Ringkasan Kalibrasi</Badge>
                <ShieldCheck className="text-primary" />
              </div>
              <CardTitle className="mt-1">
                {activeReg?.label ?? "Jalur Umum (Reguler)"}
              </CardTitle>
              <CardDescription>
                Parameter resmi CAT SKD yang aktif pada akun belajar Anda.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Durasi CAT</div>
                  <div className="mt-1 font-heading text-xl font-semibold tabular-nums">
                    {activeReg?.durationMinutes ?? 100} Menit
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Komposisi Soal</div>
                  <div className="mt-1 font-heading text-xl font-semibold tabular-nums">
                    {activeReg?.totalQuestions ?? 110} Soal
                  </div>
                </div>
              </div>

              <Separator />

              <div className="flex flex-col gap-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Ambang Batas TWK (30 soal)
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {activeReg?.pgTwk !== null && activeReg?.pgTwk !== undefined
                      ? `Min ${activeReg.pgTwk} / 150`
                      : "Mengikuti Total"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Ambang Batas TIU (35 soal)
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {activeReg?.pgTiu !== null && activeReg?.pgTiu !== undefined
                      ? `Min ${activeReg.pgTiu} / 175`
                      : "Mengikuti Total"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Ambang Batas TKP (45 soal)
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {activeReg?.pgTkp !== null && activeReg?.pgTkp !== undefined
                      ? `Min ${activeReg.pgTkp} / 225`
                      : "Mengikuti Total"}
                  </span>
                </div>
                {activeReg?.pgTotalMin !== null &&
                  activeReg?.pgTotalMin !== undefined && (
                    <div className="flex items-center justify-between border-t pt-2">
                      <span className="font-medium text-foreground">
                        Minimal Skor Kumulatif
                      </span>
                      <Badge variant="default" className="font-mono tabular-nums">
                        {activeReg.pgTotalMin} / 550
                      </Badge>
                    </div>
                  )}
              </div>

              <Alert>
                <GraduationCap />
                <AlertTitle>Target Kualifikasi Tersimpan</AlertTitle>
                <AlertDescription className="text-xs">
                  {EDUCATION_OPTIONS.find((e) => e.value === educationLevel)
                    ?.label ?? educationLevel}{" "}
                  · {major || "Belum diisi"}
                </AlertDescription>
              </Alert>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              <Button asChild className="min-h-10 w-full">
                <Link to="/tryout">
                  <Timer data-icon="inline-start" />
                  Buka Simulasi CAT 110 Soal
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-10 w-full">
                <Link to="/materi">
                  <BookOpen data-icon="inline-start" />
                  Pelajari Materi SKD 2026
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </aside>
      </form>
    </div>
  );
}
