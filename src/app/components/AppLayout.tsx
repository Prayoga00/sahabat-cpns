import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  Compass,
  CreditCard,
  FileText,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Moon,
  Play,
  ShieldCheck,
  Sun,
  Target,
} from "lucide-react";
import { useTheme } from "next-themes";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthenticatorDialog } from "@/app/components/AuthenticatorDialog";
import { fetchProfile, fetchRegulations } from "@/app/lib/api-client";
import { logoutPortal } from "@/app/lib/auth-client";
import { getActiveScopeUser } from "@/app/lib/auth-scope";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  {
    to: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    match: ["/dashboard", "/"],
  },
  {
    to: "/tryout",
    label: "Paket Tryout CAT",
    icon: Layers,
    match: ["/tryout"],
  },
  {
    to: "/drilling",
    label: "Drilling Soal",
    icon: Target,
    match: ["/drilling"],
  },
  {
    to: "/materi",
    label: "Materi Belajar",
    icon: BookOpen,
    match: ["/materi"],
  },
  {
    to: "/analisa",
    label: "Analisis Hasil Belajar",
    icon: BarChart3,
    match: ["/analisa"],
  },
  {
    to: "/formasi",
    label: "Info Formasi 2026",
    icon: Building2,
    match: ["/formasi"],
  },
  {
    to: "/onboarding",
    label: "Kalibrasi Jalur",
    icon: Compass,
    match: ["/onboarding"],
  },
  {
    to: "/paket",
    label: "Paket Belajar",
    icon: CreditCard,
    match: ["/paket", "/pricing"],
  },
] as const;

function getPageHeaderMeta(pathname: string): {
  eyebrow: string;
  title: string;
} {
  if (pathname.startsWith("/materi")) {
    return {
      eyebrow: "MODUL KURIKULUM • 26 SUB-TOPIK",
      title: "Materi Belajar SKD",
    };
  }
  if (pathname.startsWith("/drilling")) {
    return {
      eyebrow: "LATIHAN FOKUS • TWK · TIU · TKP",
      title: "Drilling Soal SKD",
    };
  }
  if (pathname.startsWith("/tryout/bundling")) {
    return {
      eyebrow: "SERI BUNDLING • SKD 2026",
      title: "Seri Bundling Tryout",
    };
  }
  if (pathname.startsWith("/tryout/riwayat")) {
    return {
      eyebrow: "RIWAYAT CAT • SKD 2026",
      title: "Histori Tryout CAT",
    };
  }
  if (pathname.startsWith("/tryout/hasil")) {
    return {
      eyebrow: "RINGKASAN SKOR • PASSING GRADE",
      title: "Hasil Ujian Tryout",
    };
  }
  if (pathname.startsWith("/tryout/pembahasan")) {
    return {
      eyebrow: "KOREKSI PER NOMOR • 110 SOAL",
      title: "Pembahasan Soal CAT",
    };
  }
  if (pathname.startsWith("/tryout/")) {
    return {
      eyebrow: "SIMULASI RESMI • 110 SOAL",
      title: "Sesi Ujian CAT",
    };
  }
  if (pathname.startsWith("/tryout")) {
    return {
      eyebrow: "BANK SIMULASI • STANDAR BKN",
      title: "Paket Tryout CAT",
    };
  }
  if (pathname.startsWith("/analisa")) {
    return {
      eyebrow: "CAPAIANKU • STATISTIK SKD 2026",
      title: "Analisis Hasil Belajar",
    };
  }
  if (pathname.startsWith("/formasi")) {
    return {
      eyebrow: "DIREKTORI NASIONAL • 2026",
      title: "Info & Pin Formasi",
    };
  }
  if (pathname.startsWith("/onboarding")) {
    return {
      eyebrow: "REGULASI • KEPMENPAN-RB 2026",
      title: "Kalibrasi Jalur",
    };
  }
  if (pathname.startsWith("/paket") || pathname.startsWith("/pricing")) {
    return {
      eyebrow: "AKSES & BUNDLING • SAHABAT CPNS",
      title: "Paket Belajar & Harga",
    };
  }
  return {
    eyebrow: "PLATFORM • PORTAL PESERTA",
    title: "Dashboard Belajar",
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function SidebarToggleControl() {
  const { open, isMobile } = useSidebar();
  const label = isMobile
    ? "Buka menu navigasi"
    : open
      ? "Perkecil menu samping (⌘B)"
      : "Perluas menu samping (⌘B)";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SidebarTrigger
          className="size-10 rounded-xl border border-border bg-card shadow-xs"
          aria-label={label}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

interface TryoutNavItemProps {
  isTryoutSection: boolean;
  isPaketActive: boolean;
  isHistoryActive: boolean;
  tryoutSubOpen: boolean;
  onToggleSub: () => void;
}

function TryoutNavItem({
  isTryoutSection,
  isPaketActive,
  isHistoryActive,
  tryoutSubOpen,
  onToggleSub,
}: TryoutNavItemProps) {
  const { state, isMobile } = useSidebar();
  const isCollapsedDesktop = state === "collapsed" && !isMobile;

  if (isCollapsedDesktop) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  type="button"
                  isActive={isTryoutSection}
                  aria-label="Menu Tryout CAT"
                  className={cn(
                    "rounded-xl transition-colors",
                    isTryoutSection
                      ? "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! shadow-sm [&>svg]:text-sidebar-primary-foreground!"
                      : "font-semibold text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <Layers />
                  <span>Tryout CAT</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right" align="center">
              Tryout CAT
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent side="right" align="start" sideOffset={12} className="w-52">
            <DropdownMenuLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Tryout CAT
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                to="/tryout"
                className={cn(
                  "flex items-center gap-2.5 font-medium",
                  isPaketActive &&
                    "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! [&>svg]:text-sidebar-primary-foreground!"
                )}
              >
                <FileText className="size-4" />
                <span>Paket Soal</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link
                to="/tryout/riwayat"
                className={cn(
                  "flex items-center gap-2.5 font-medium",
                  isHistoryActive &&
                    "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! [&>svg]:text-sidebar-primary-foreground!"
                )}
              >
                <History className="size-4" />
                <span>Histori Tryout</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        type="button"
        tooltip="Tryout CAT"
        aria-expanded={tryoutSubOpen}
        onClick={onToggleSub}
        className={cn(
          "rounded-xl text-sm transition-colors",
          isTryoutSection
            ? "bg-sidebar-accent/70 font-bold text-sidebar-accent-foreground"
            : "font-semibold text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        <Layers />
        <span>Tryout CAT</span>
        <ChevronDown
          className={cn(
            "ml-auto transition-transform duration-200 group-data-[collapsible=icon]:hidden",
            tryoutSubOpen && "rotate-180"
          )}
        />
      </SidebarMenuButton>
      {tryoutSubOpen && (
        <SidebarMenuSub className="mt-1 gap-1">
          <SidebarMenuSubItem>
            <SidebarMenuSubButton
              asChild
              isActive={isPaketActive}
              className={cn(
                "min-h-9 rounded-lg px-3 text-xs transition-colors",
                isPaketActive
                  ? "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! shadow-xs [&>svg]:text-sidebar-primary-foreground!"
                  : "font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Link to="/tryout">
                <FileText />
                <span>Paket Soal</span>
              </Link>
            </SidebarMenuSubButton>
          </SidebarMenuSubItem>
          <SidebarMenuSubItem>
            <SidebarMenuSubButton
              asChild
              isActive={isHistoryActive}
              className={cn(
                "min-h-9 rounded-lg px-3 text-xs transition-colors",
                isHistoryActive
                  ? "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! shadow-xs [&>svg]:text-sidebar-primary-foreground!"
                  : "font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Link to="/tryout/riwayat">
                <History />
                <span>Histori Tryout</span>
              </Link>
            </SidebarMenuSubButton>
          </SidebarMenuSubItem>
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();
  const [tryoutSubOpen, setTryoutSubOpen] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [auth2faOpen, setAuth2faOpen] = useState(false);
  const isTryoutSubPage =
    location.pathname.startsWith("/tryout/bundling") ||
    location.pathname.startsWith("/tryout/riwayat") ||
    location.pathname.startsWith("/tryout/hasil") ||
    location.pathname.startsWith("/tryout/pembahasan");
  const isTryoutActiveRoute =
    location.pathname.startsWith("/tryout/") && !isTryoutSubPage;

  useEffect(() => {
    if (location.pathname.startsWith("/tryout")) {
      setTryoutSubOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        "content",
        resolvedTheme === "dark" ? "#17162e" : "#f5f6fb"
      );
    }
  }, [resolvedTheme]);

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
    staleTime: 60_000,
  });

  const scopeUser = getActiveScopeUser();

  const { data: profileData } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: Boolean(scopeUser) && !isLoggingOut,
    staleTime: 60_000,
  });
  const displayName = profileData?.fullName ?? scopeUser?.fullName ?? "Peserta CPNS";
  const displayEmail = profileData?.email ?? scopeUser?.email ?? "";
  const displaySubtitle =
    profileData?.major ??
    (displayEmail || "Calon ASN 2026");

  const activeTrack = profileData?.selectedTrack ?? "UMUM";
  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === activeTrack
  );
  const trackLabel =
    profileData?.activeTrackLabel ?? activeReg?.label ?? "Jalur Umum (Reguler)";
  const durationMinutes = activeReg?.durationMinutes ?? 100;
  const headerMeta = getPageHeaderMeta(location.pathname);

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await queryClient.cancelQueries();
      await logoutPortal();
      queryClient.setQueryData(["auth-session"], {
        authenticated: false,
        googleOAuthEnabled: false,
        user: null,
        appliedRegulation: null,
        authMode: "supabase",
      });
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== "auth-session",
      });
      toast.success("Anda telah keluar dari portal.");
      navigate("/login", { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <SidebarProvider defaultOpen={!isTryoutActiveRoute}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <Sidebar collapsible="icon">
        <SidebarHeader className="flex h-16 shrink-0 justify-center border-b border-sidebar-border px-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <SidebarMenu className="group-data-[collapsible=icon]:items-center">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                asChild
                tooltip="Sahabat CPNS — Dashboard"
                className="h-11 rounded-xl hover:bg-sidebar-accent/60"
              >
                <Link to="/dashboard" aria-label="Sahabat CPNS — Dashboard">
                  <div className="flex items-center group-data-[collapsible=icon]:hidden">
                    <img
                      src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-text-default.svg")}
                      alt="Sahabat CPNS"
                      width={142}
                      height={42}
                      className="block h-9 w-auto max-w-full object-contain dark:hidden"
                    />
                    <img
                      src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-text-black-white.svg")}
                      alt="Sahabat CPNS"
                      width={142}
                      height={42}
                      className="hidden h-9 w-auto max-w-full object-contain dark:block"
                    />
                  </div>
                  <div className="hidden size-7 items-center justify-center group-data-[collapsible=icon]:flex">
                    <img
                      src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-default.svg")}
                      alt="Sahabat CPNS"
                      width={28}
                      height={28}
                      className="block size-7 object-contain dark:hidden"
                    />
                    <img
                      src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-white.svg")}
                      alt="Sahabat CPNS"
                      width={28}
                      height={28}
                      className="hidden size-7 object-contain dark:block"
                    />
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent className="px-0 py-0">
          <SidebarGroup className="p-2.5 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:py-3">
            <SidebarGroupLabel className="px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground group-data-[collapsible=icon]:hidden">
              Menu Utama
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  if (item.to === "/tryout") {
                    const isTryoutSection =
                      location.pathname.startsWith("/tryout");
                    const isPaketActive =
                      location.pathname === "/tryout" ||
                      location.pathname.startsWith("/tryout/bundling") ||
                      isTryoutActiveRoute;
                    const isHistoryActive =
                      location.pathname.startsWith("/tryout/riwayat") ||
                      location.pathname.startsWith("/tryout/hasil") ||
                      location.pathname.startsWith("/tryout/pembahasan");

                    return (
                      <TryoutNavItem
                        key={item.to}
                        isTryoutSection={isTryoutSection}
                        isPaketActive={isPaketActive}
                        isHistoryActive={isHistoryActive}
                        tryoutSubOpen={tryoutSubOpen}
                        onToggleSub={() => setTryoutSubOpen((prev) => !prev)}
                      />
                    );
                  }

                  const active = item.match.some((prefix) =>
                    prefix === "/"
                      ? location.pathname === "/"
                      : location.pathname.startsWith(prefix)
                  );
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className={cn(
                          "rounded-xl text-sm transition-colors",
                          active
                            ? "bg-sidebar-primary! font-bold text-sidebar-primary-foreground! shadow-sm [&>svg]:text-sidebar-primary-foreground!"
                            : "font-semibold text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                      >
                        <Link to={item.to} aria-label={item.label}>
                          <Icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border p-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:py-3">
          <div className="flex flex-col gap-2.5 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center gap-2.5 rounded-xl border border-sidebar-border bg-card p-2.5 shadow-xs">
              <Avatar className="size-9 shrink-0">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                  {getInitials(displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-foreground">
                    {displayName}
                  </span>
                </div>
                <p className="truncate text-[11px] font-medium text-muted-foreground">
                  {displaySubtitle}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-sidebar-border bg-card/80 px-3 py-2 text-[11px] text-muted-foreground tabular-nums">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck className="size-3.5 shrink-0 text-success" />
                <span className="truncate">{trackLabel}</span>
              </div>
              <div className="mt-0.5 flex items-center justify-between">
                <span>Durasi {durationMinutes} mnt</span>
                <Link
                  to="/onboarding"
                  className="font-semibold text-primary hover:underline"
                >
                  Ubah
                </Link>
              </div>
            </div>
          </div>

          <div className="hidden group-data-[collapsible=icon]:flex">
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/onboarding"
                  aria-label={`${displayName} — ${trackLabel} (${durationMinutes} menit)`}
                  className="relative flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-sidebar-accent focus-visible:ring-2"
                >
                  <Avatar className="size-8 border border-sidebar-border shadow-xs">
                    <AvatarFallback className="bg-primary text-[11px] font-bold text-primary-foreground">
                      {getInitials(displayName)}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 bottom-1.5 size-2.5 rounded-full bg-success ring-2 ring-sidebar"
                  />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right" align="center">
                <p className="font-semibold">{displayName}</p>
                <p className="text-[11px] opacity-85">
                  {trackLabel} · {durationMinutes} mnt
                </p>
              </TooltipContent>
            </Tooltip>
          </div>

          <SidebarMenu className="group-data-[collapsible=icon]:items-center">
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                tooltip="Beranda Publik"
                className="rounded-xl font-medium"
              >
                <a href={resolvePublicUrl("")} aria-label="Beranda Publik">
                  <ArrowLeft />
                  <span>Beranda Publik</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Keluar Portal"
                disabled={isLoggingOut}
                onClick={handleLogout}
                aria-label="Keluar dari Portal"
                className="rounded-xl font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut />
                <span>{isLoggingOut ? "Keluar..." : "Keluar Portal"}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border bg-sidebar px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarToggleControl />
            <div className="min-w-0">
              <div className="hidden text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:block">
                {headerMeta.eyebrow}
              </div>
              <h1 className="truncate text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                {headerMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link to="/onboarding" className="hidden md:inline-flex">
              <Badge
                variant="outline"
                className="h-9 gap-2 rounded-xl border-border bg-card px-3 font-medium text-foreground shadow-xs tabular-nums"
              >
                <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                <span className="max-w-44 truncate">{trackLabel}</span>
                <span className="font-mono text-xs text-primary">
                  {durationMinutes} mnt
                </span>
              </Badge>
            </Link>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 rounded-xl bg-card shadow-xs"
                  onClick={toggleTheme}
                  aria-label={
                    resolvedTheme === "dark"
                      ? "Aktifkan mode terang"
                      : "Aktifkan mode gelap"
                  }
                >
                  {resolvedTheme === "dark" ? <Sun /> : <Moon />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {resolvedTheme === "dark" ? "Mode Terang" : "Mode Gelap"}
              </TooltipContent>
            </Tooltip>

            {!isTryoutActiveRoute && (
              <Button
                asChild
                className="font-bold shadow-xs"
              >
                <Link to="/tryout">
                  <Play data-icon="inline-start" />
                  <span className="hidden sm:inline">Mulai Ujian</span>
                  <span className="sm:hidden">CAT</span>
                </Link>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Menu akun ${displayName}`}
                  className="h-10 gap-2 rounded-xl bg-card px-2.5 shadow-xs"
                >
                  <Avatar className="size-6">
                    <AvatarFallback className="bg-primary text-[10px] font-bold text-primary-foreground">
                      {getInitials(displayName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-28 truncate text-xs font-semibold lg:inline">
                    {displayName}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="space-y-0.5">
                  <p className="truncate text-xs font-bold">{displayName}</p>
                  {displayEmail && (
                    <p className="truncate text-[11px] font-normal text-muted-foreground">
                      {displayEmail}
                    </p>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/onboarding" className="flex items-center gap-2">
                    <Compass className="size-4" />
                    <span>Kalibrasi Jalur</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setAuth2faOpen(true)}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" />
                    <span>Keamanan &amp; Authenticator</span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={resolvePublicUrl("")} className="flex items-center gap-2">
                    <ArrowLeft className="size-4" />
                    <span>Beranda Publik</span>
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={isLoggingOut}
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-destructive focus:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>{isLoggingOut ? "Keluar..." : "Keluar Portal"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
            {children}
          </div>
        </main>

        <footer className="mt-auto border-t bg-card px-4 py-4 text-center text-xs text-muted-foreground">
          <span translate="no">Sahabat CPNS</span> 2026 · Simulasi CAT SKD 110 Soal &amp; Analisis Hasil Belajar KepmenPAN-RB 2026
        </footer>
      </SidebarInset>
      <AuthenticatorDialog open={auth2faOpen} onOpenChange={setAuth2faOpen} />
    </SidebarProvider>
  );
}
