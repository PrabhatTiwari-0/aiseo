"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { SkeletonTableRows } from "@/components/hud/ui/Skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** Screen-reader-only header text when the visible header is empty (e.g. checkbox or actions columns). */
  srHeader?: string;
  align?: "left" | "right";
  width?: string;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  selectedKey,
  onSelectRow,
  loading = false,
  emptyState,
  enableKeyboardNav = true,
  className = "",
}: {
  rows: T[];
  columns: Array<DataTableColumn<T>>;
  rowKey: (row: T) => string;
  selectedKey?: string | null;
  onSelectRow?: (row: T) => void;
  loading?: boolean;
  emptyState?: ReactNode;
  enableKeyboardNav?: boolean;
  className?: string;
}) {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!enableKeyboardNav || !onSelectRow || rows.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key !== "j" && e.key !== "k" && e.key !== "Enter") return;

      const anchorKey = focusedKey ?? selectedKey ?? null;
      const idx = anchorKey ? rows.findIndex((r) => rowKey(r) === anchorKey) : -1;

      if (e.key === "j") {
        e.preventDefault();
        const nextIdx = Math.min(rows.length - 1, idx + 1);
        const nextKey = rowKey(rows[nextIdx]);
        setFocusedKey(nextKey);
        rowRefs.current[nextKey]?.focus();
      } else if (e.key === "k") {
        e.preventDefault();
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        const prevKey = rowKey(rows[prevIdx]);
        setFocusedKey(prevKey);
        rowRefs.current[prevKey]?.focus();
      } else if (e.key === "Enter" && document.activeElement?.tagName === "TR") {
        const activeIdx = focusedKey ? rows.findIndex((r) => rowKey(r) === focusedKey) : idx;
        if (activeIdx >= 0) {
          e.preventDefault();
          onSelectRow(rows[activeIdx]);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enableKeyboardNav, focusedKey, onSelectRow, rowKey, rows, selectedKey]);

  if (loading) return <SkeletonTableRows rows={5} />;
  if (rows.length === 0 && emptyState) return <>{emptyState}</>;

  // For phone two-line layout: skip pure checkbox/chevron utility columns when computing line 1 & line 2
  const contentCols = columns.filter((c) => c.key !== "open" && c.key !== "select");
  const selectCol = columns.find((c) => c.key === "select");
  const primaryCol = contentCols[0];
  const metaCols = contentCols.slice(1);

  return (
    <div className={`overflow-hidden rounded-card border border-line bg-surface ${className}`}>
      {/* Phone (<768px): compact two-line list items so key status & gain never clip off-screen */}
      <div className="divide-y divide-line md:hidden">
        {rows.map((row) => {
          const key = rowKey(row);
          const selected = selectedKey === key;
          return (
            <div
              key={key}
              onClick={() => onSelectRow?.(row)}
              className={`space-y-1.5 px-3 py-3 transition-colors ${
                onSelectRow ? "cursor-pointer" : ""
              } ${
                selected
                  ? "bg-neutral-subtle shadow-[inset_2px_0_0_var(--accent)]"
                  : "hover:bg-neutral-subtle/60"
              }`}
            >
              <div className="flex items-start gap-2">
                {selectCol && <div className="pt-0.5">{selectCol.render(row)}</div>}
                {primaryCol && (
                  <div className="min-w-0 flex-1 line-clamp-2 text-body font-medium text-ink">
                    {primaryCol.render(row)}
                  </div>
                )}
              </div>
              {metaCols.length > 0 && (
                <div className={`flex flex-wrap items-center gap-2 ${selectCol ? "pl-7" : ""}`}>
                  {metaCols.map((col) => (
                    <div key={col.key} className="text-body-sm text-ink-2">
                      {col.render(row)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop (>=768px): full tabular grid */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 border-b border-line bg-surface">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={col.width ? { width: col.width } : undefined}
                  className={`px-3 py-2.5 text-caption text-muted ${
                    col.align === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {col.header || (col.srHeader ? <span className="sr-only">{col.srHeader}</span> : null)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => {
              const key = rowKey(row);
              const selected = selectedKey === key;
              return (
                <tr
                  key={key}
                  ref={(el) => {
                    rowRefs.current[key] = el;
                  }}
                  tabIndex={onSelectRow ? 0 : undefined}
                  onFocus={() => setFocusedKey(key)}
                  onClick={() => {
                    setFocusedKey(key);
                    onSelectRow?.(row);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && onSelectRow) {
                      e.preventDefault();
                      onSelectRow(row);
                    }
                  }}
                  className={`h-[44px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    onSelectRow ? "cursor-pointer" : ""
                  } ${
                    selected
                      ? "bg-neutral-subtle shadow-[inset_2px_0_0_var(--accent)]"
                      : "hover:bg-neutral-subtle/60"
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-2 text-body-sm text-ink ${
                        col.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
