"use client";

import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { create } from "zustand";

export interface ToastItem {
  id: string;
  message: string;
  tone?: "success" | "error" | "info";
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (item: Omit<ToastItem, "id">) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (item) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...item, id }] }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4000);
    }
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function pushToast(
  message: string,
  opts?: { tone?: "success" | "error" | "info"; undoLabel?: string; onUndo?: () => void },
) {
  useToastStore.getState().push({ message, ...opts });
}

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-3.5 py-2.5 text-body-sm text-ink shadow-quiet-lg"
        >
          <div className="flex min-w-0 items-center gap-2">
            {t.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success-ink" aria-hidden />
            ) : t.tone === "error" ? (
              <XCircle className="h-4 w-4 shrink-0 text-error-ink" aria-hidden />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
            )}
            <span className="truncate">{t.message}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {t.onUndo && (
              <button
                type="button"
                onClick={() => {
                  t.onUndo?.();
                  dismiss(t.id);
                }}
                className="min-h-[32px] rounded-control px-2 text-caption font-semibold text-accent-ink hover:bg-neutral-subtle"
              >
                {t.undoLabel ?? "Undo"}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
