import { ShieldAlert } from "lucide-react";
import {
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
} from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const COPY_PROTECTED_TOAST_ID = "sahabat-cpns-copy-protection";
const TOAST_COOLDOWN_MS = 2500;
let lastProtectionToastAt = 0;

export const COPY_PROTECTION_MESSAGE =
  "Soal, jawaban, dan pembahasan dilindungi dan tidak dapat disalin untuk menjaga legitimasi materi.";

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === "undefined") return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return Boolean(target.isContentEditable);
}

function isInsideProtectedRegion(target: EventTarget | null): boolean {
  if (!target || typeof Element === "undefined") return false;
  if (target instanceof Element) {
    return Boolean(target.closest('[data-copy-protected="true"]'));
  }
  if (target instanceof Node && target.parentElement) {
    return Boolean(target.parentElement.closest('[data-copy-protected="true"]'));
  }
  return false;
}

function selectionTouchesProtectedRegion(): boolean {
  if (typeof window === "undefined") return false;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
  for (let i = 0; i < sel.rangeCount; i += 1) {
    const range = sel.getRangeAt(i);
    if (
      isInsideProtectedRegion(range.commonAncestorContainer) ||
      isInsideProtectedRegion(range.startContainer) ||
      isInsideProtectedRegion(range.endContainer)
    ) {
      return true;
    }
  }
  return false;
}

function clearCurrentSelection(): void {
  if (typeof window === "undefined") return;
  try {
    window.getSelection()?.removeAllRanges();
  } catch {
    // Abaikan jika browser menolak penghapusan seleksi
  }
}

export function notifyCopyProtectionBlocked(reason?: string): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastProtectionToastAt < TOAST_COOLDOWN_MS) return;
  lastProtectionToastAt = now;
  toast.warning("Konten Terlindungi", {
    id: COPY_PROTECTED_TOAST_ID,
    description: reason ?? COPY_PROTECTION_MESSAGE,
  });
}

export interface CopyShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

/**
 * Mengecek apakah kombinasi tombol merupakan shortcut copy/cut/select-all/print/save/inspect
 * yang harus diblokir saat soal, jawaban, atau pembahasan sedang aktif.
 */
export function isBlockedCopyShortcut(
  event: CopyShortcutEventLike,
  target?: EventTarget | null
): boolean {
  const key = event.key?.toLowerCase() ?? "";
  if (key === "f12" || key === "printscreen") {
    return true;
  }

  const editable = isEditableElement(target ?? null);
  const hasPrimaryModifier = Boolean(event.ctrlKey || event.metaKey);
  if (!hasPrimaryModifier) {
    return false;
  }

  // Izinkan salin/pilih teks pada kolom input pencarian atau formulir non-soal
  if (editable && !isInsideProtectedRegion(target ?? null)) {
    return false;
  }

  if (
    key === "c" ||
    key === "x" ||
    key === "a" ||
    key === "p" ||
    key === "s" ||
    key === "u" ||
    key === "insert"
  ) {
    return true;
  }

  const isDevToolsCombo =
    (Boolean(event.ctrlKey) && Boolean(event.shiftKey)) ||
    (Boolean(event.metaKey) && Boolean(event.altKey));
  if (isDevToolsCombo && (key === "i" || key === "j" || key === "k")) {
    return true;
  }

  return false;
}

/**
 * Mengaktifkan proteksi keyboard shortcut & clipboard pada tingkat halaman
 * selama halaman soal, jawaban, atau pembahasan sedang dibuka.
 */
export function useCopyProtectionGuard(active: boolean): void {
  const triggerBlockedFeedback = useCallback(() => {
    clearCurrentSelection();
    notifyCopyProtectionBlocked();
  }, []);

  useEffect(() => {
    if (!active || typeof window === "undefined") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isBlockedCopyShortcut(e, e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      triggerBlockedFeedback();
    };

    const handleClipboardEvent = (e: ClipboardEvent) => {
      const fromEditable =
        isEditableElement(e.target) && !isInsideProtectedRegion(e.target);
      if (fromEditable && !selectionTouchesProtectedRegion()) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      try {
        e.clipboardData?.setData("text/plain", "");
      } catch {
        // Browser dapat membatasi penulisan clipboard di luar gesture tertentu
      }
      triggerBlockedFeedback();
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (!isInsideProtectedRegion(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      triggerBlockedFeedback();
    };

    const handleSelectOrDragStart = (e: Event) => {
      if (!isInsideProtectedRegion(e.target)) return;
      e.preventDefault();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("copy", handleClipboardEvent, true);
    window.addEventListener("cut", handleClipboardEvent, true);
    window.addEventListener("contextmenu", handleContextMenu, true);
    window.addEventListener("selectstart", handleSelectOrDragStart, true);
    window.addEventListener("dragstart", handleSelectOrDragStart, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("copy", handleClipboardEvent, true);
      window.removeEventListener("cut", handleClipboardEvent, true);
      window.removeEventListener("contextmenu", handleContextMenu, true);
      window.removeEventListener("selectstart", handleSelectOrDragStart, true);
      window.removeEventListener("dragstart", handleSelectOrDragStart, true);
    };
  }, [active, triggerBlockedFeedback]);
}

export interface CopyProtectedContentProps {
  children: ReactNode;
  className?: string;
  label?: string;
  showNoticeBadge?: boolean;
}

/**
 * Pembungkus konten soal, pilihan jawaban, dan pembahasan agar teks maupun gambar
 * tidak dapat diseleksi, diseret, diklik kanan salin, atau dicetak.
 */
export function CopyProtectedContent({
  children,
  className,
  label = "Soal, jawaban & pembahasan dilindungi (anti-salin)",
  showNoticeBadge = false,
}: CopyProtectedContentProps) {
  const blockContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    clearCurrentSelection();
    notifyCopyProtectionBlocked();
  };

  const blockClipboard = (e: ReactClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.clipboardData.setData("text/plain", "");
    } catch {
      // Abaikan
    }
    clearCurrentSelection();
    notifyCopyProtectionBlocked();
  };

  const blockDrag = (e: ReactDragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  return (
    <div
      data-copy-protected="true"
      aria-label={label}
      onContextMenu={blockContextMenu}
      onCopy={blockClipboard}
      onCut={blockClipboard}
      onDragStart={blockDrag}
      className={cn("protected-exam-surface", className)}
    >
      {showNoticeBadge && (
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/55 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <ShieldAlert className="size-3.5 text-primary" aria-hidden="true" />
          <span>Konten Soal &amp; Pembahasan Terlindungi (Anti-Copy)</span>
        </div>
      )}
      {children}
    </div>
  );
}
