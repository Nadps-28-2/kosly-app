"use client";

import React, { useMemo, useState } from "react";
import { formatPeriodLabel, formatRupiah, getCurrentWIBPeriod } from "@/lib/format";
import { ManagedInvoiceView } from "@/types/kosly";
import { TrendingUpIcon } from "@/components/Icons";

interface IncomeLineChartProps {
  managedInvoiceViews: ManagedInvoiceView[];
}

type ChartMetric = "nominal" | "persentase";
type ChartRange = "6m" | "3m";

interface ChartPoint {
  periode: string;
  shortLabel: string;
  fullLabel: string;
  pemasukanTerbayar: number;
  targetTagihan: number;
  jumlahTerbayar: number;
  totalTagihanCount: number;
  persenLunas: number;
}

const SHORT_MONTHS: Record<string, string> = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr",
  "05": "Mei", "06": "Jun", "07": "Jul", "08": "Agu",
  "09": "Sep", "10": "Okt", "11": "Nov", "12": "Des",
};

/** Return last N YYYY-MM periods ending at currentPeriod */
function getRecentPeriods(currentPeriod: string, count: number): string[] {
  const [y, m] = currentPeriod.split("-").map(Number);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    let month = m - i;
    let year = y;
    while (month <= 0) { month += 12; year -= 1; }
    result.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return result;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i];
    const next = coords[i + 1];
    const midX = (curr.x + next.x) / 2;
    path += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

export function IncomeLineChart({
  managedInvoiceViews,
}: IncomeLineChartProps) {
  const [metric, setMetric] = useState<ChartMetric>("nominal");
  const [range, setRange] = useState<ChartRange>("6m");
  const currentPeriod = getCurrentWIBPeriod();
  const [selectedPeriod, setSelectedPeriod] = useState<string>(currentPeriod);

  const points = useMemo<ChartPoint[]>(() => {
    const livePeriods = getRecentPeriods(currentPeriod, 6);

    const allPoints: ChartPoint[] = livePeriods.map((periode) => {
      const mList = managedInvoiceViews.filter((inv) => inv.periode === periode);
      const mPaid = mList.filter((inv) => inv.status === "LUNAS");

      const targetTagihan = mList.reduce((s, inv) => s + inv.totalTagihan, 0);
      const pemasukanTerbayar = mPaid.reduce((s, inv) => s + inv.totalTagihan, 0);
      const jumlahTerbayar = mPaid.length;
      const totalTagihanCount = mList.length;

      const monthCode = periode.split("-")[1] ?? "";
      const persen =
        targetTagihan > 0
          ? Math.round((pemasukanTerbayar / targetTagihan) * 100)
          : 0;

      return {
        periode,
        shortLabel: SHORT_MONTHS[monthCode] ?? periode,
        fullLabel: formatPeriodLabel(periode),
        pemasukanTerbayar,
        targetTagihan,
        jumlahTerbayar,
        totalTagihanCount,
        persenLunas: persen,
      };
    });

    return range === "3m" ? allPoints.slice(-3) : allPoints;
  }, [managedInvoiceViews, currentPeriod, range]);

  const activePoint =
    points.find((p) => p.periode === selectedPeriod) ??
    points[points.length - 1] ??
    null;

  const avgIncome = useMemo(() => {
    if (points.length === 0) return 0;
    const total = points.reduce((s, p) => s + p.pemasukanTerbayar, 0);
    return Math.round(total / points.length);
  }, [points]);

  const width = 680;
  const height = 240;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxNominal = useMemo(() => {
    const rawMax = Math.max(
      14000000,
      ...points.map((p) => Math.max(p.pemasukanTerbayar, p.targetTagihan))
    );
    return Math.ceil(rawMax / 5000000) * 5000000;
  }, [points]);

  const yTicks = useMemo(() => {
    if (metric === "persentase") return [0, 25, 50, 75, 100];
    const step = maxNominal / 3;
    return [0, Math.round(step), Math.round(step * 2), maxNominal];
  }, [metric, maxNominal]);

  const getY = (val: number) => {
    const maxVal = metric === "persentase" ? 100 : maxNominal;
    const ratio = maxVal > 0 ? Math.min(Math.max(val / maxVal, 0), 1) : 0;
    return padTop + plotH - ratio * plotH;
  };

  const getX = (index: number) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (points.length - 1)) * plotW;
  };

  const primaryCoords = points.map((p, idx) => ({
    x: getX(idx),
    y: getY(metric === "persentase" ? p.persenLunas : p.pemasukanTerbayar),
  }));

  const targetCoords =
    metric === "nominal"
      ? points.map((p, idx) => ({ x: getX(idx), y: getY(p.targetTagihan) }))
      : [];

  const primaryPath = buildSmoothPath(primaryCoords);
  const targetPath = buildSmoothPath(targetCoords);
  const areaPath =
    primaryCoords.length > 1
      ? `${primaryPath} L ${primaryCoords[primaryCoords.length - 1].x} ${
          padTop + plotH
        } L ${primaryCoords[0].x} ${padTop + plotH} Z`
      : "";

  const formatYTick = (tick: number) => {
    if (metric === "persentase") return `${tick}%`;
    if (tick === 0) return "Rp0";
    return `Rp${(tick / 1000000).toFixed(tick % 1000000 === 0 ? 0 : 1)} jt`;
  };

  const chartYearLabel = points.length > 0
    ? points[0].periode.split("-")[0] === points[points.length - 1].periode.split("-")[0]
      ? points[0].periode.split("-")[0]
      : `${points[0].periode.split("-")[0]}–${points[points.length - 1].periode.split("-")[0]}`
    : "";

  return (
    <section
      className="kosly-card p-5 sm:p-6 space-y-4"
      aria-labelledby="income-chart-heading"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="kosly-icon-badge mt-0.5">
            <TrendingUpIcon className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="income-chart-heading"
              className="text-[20px] font-bold leading-snug"
            >
              Tren Pemasukan Kos
            </h2>
            <p className="text-[13px] mt-0.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
              {points.length > 0
                ? `Rata-rata terbayar ${formatRupiah(avgIncome)}/bulan · Klik atau arahkan ke titik bulan untuk rincian`
                : "Grafik akan muncul setelah data tagihan tersedia."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex p-1 rounded-[10px] border"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}
            role="tablist"
            aria-label="Pilih metrik grafik"
          >
            {(
              [
                { key: "nominal", label: "Pemasukan (Rp)" },
                { key: "persentase", label: "Pelunasan (%)" },
              ] as const
            ).map((opt) => {
              const active = metric === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMetric(opt.key)}
                  className="min-h-[34px] px-3 rounded-[8px] text-[13px] font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--brand-primary)" : "transparent",
                    color: active ? "#FFFFFF" : "var(--text-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex p-1 rounded-[10px] border"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}
            role="tablist"
            aria-label="Pilih rentang bulan"
          >
            {(
              [
                { key: "6m", label: "6 Bulan" },
                { key: "3m", label: "3 Bulan" },
              ] as const
            ).map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(opt.key)}
                  className="min-h-[34px] px-2.5 rounded-[8px] text-[13px] font-semibold cursor-pointer transition-colors tabular-nums"
                  style={{
                    backgroundColor: active ? "var(--bg-card)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {points.length === 0 ? (
        <div
          className="kosly-surface p-8 text-center text-[14px]"
          style={{ color: "var(--text-muted)" }}
        >
          Belum ada data tagihan bulanan untuk ditampilkan pada grafik.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-8 kosly-surface p-3 sm:p-4">
            <div className="flex items-center justify-between gap-4 px-1 pb-2 flex-wrap">
              <div className="flex items-center gap-4 text-[12px] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-0.5 rounded-full inline-block"
                    style={{ backgroundColor: "var(--brand-secondary)" }}
                  />
                  <span>
                    {metric === "nominal" ? "Pemasukan Terbayar" : "Tingkat Pelunasan"}
                  </span>
                </span>
                {metric === "nominal" && (
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span
                      className="w-3 border-t-2 border-dashed inline-block"
                      style={{ borderColor: "var(--border-strong)" }}
                    />
                    <span>Target Tagihan</span>
                  </span>
                )}
              </div>
              <span
                className="text-[12px] tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {points[0].shortLabel} &ndash; {points[points.length - 1].shortLabel}{" "}
                {chartYearLabel}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto overflow-visible select-none"
              role="img"
              aria-label="Grafik garis pemasukan bulanan Kosly"
            >
              <defs>
                <linearGradient id="koslyChartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D9E75" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#1D9E75" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const yPos = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft} y1={yPos} x2={width - padRight} y2={yPos}
                      stroke="var(--border-color)" strokeWidth="1"
                      strokeDasharray={tick === 0 ? undefined : "4 4"}
                    />
                    <text
                      x={padLeft - 10} y={yPos + 4}
                      textAnchor="end" fontSize="12"
                      fill="var(--text-muted)" className="tabular-nums"
                    >
                      {formatYTick(tick)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#koslyChartFill)" />}

              {metric === "nominal" && targetPath && (
                <path
                  d={targetPath} fill="none"
                  stroke="var(--border-strong)" strokeWidth="2"
                  strokeDasharray="5 5" strokeLinecap="round"
                />
              )}

              <path
                d={primaryPath} fill="none"
                stroke="var(--brand-secondary)" strokeWidth="3" strokeLinecap="round"
              />

              {activePoint && (
                <line
                  x1={getX(points.findIndex((p) => p.periode === activePoint.periode))}
                  y1={padTop}
                  x2={getX(points.findIndex((p) => p.periode === activePoint.periode))}
                  y2={padTop + plotH}
                  stroke="var(--brand-secondary)" strokeWidth="1.25"
                  strokeDasharray="3 3" opacity="0.6"
                />
              )}

              {points.map((point, idx) => {
                const cx = primaryCoords[idx].x;
                const cy = primaryCoords[idx].y;
                const isSelected = activePoint?.periode === point.periode;
                return (
                  <g
                    key={point.periode}
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedPeriod(point.periode)}
                    onClick={() => setSelectedPeriod(point.periode)}
                  >
                    <rect x={cx - 26} y={padTop} width={52} height={plotH + 30} fill="transparent" />
                    {isSelected && (
                      <circle cx={cx} cy={cy} r={10} fill="var(--brand-secondary)" opacity="0.2" />
                    )}
                    {metric === "nominal" && targetCoords[idx] && (
                      <circle
                        cx={targetCoords[idx].x} cy={targetCoords[idx].y}
                        r={isSelected ? 4 : 3}
                        fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1.75"
                      />
                    )}
                    <circle
                      cx={cx} cy={cy} r={isSelected ? 6 : 4.5}
                      fill={isSelected ? "var(--brand-primary)" : "var(--bg-surface)"}
                      stroke="var(--brand-secondary)" strokeWidth="2.5"
                    />
                    <text
                      x={cx} y={height - 10}
                      textAnchor="middle" fontSize="12.5"
                      fontWeight={isSelected ? "700" : "500"}
                      fill={isSelected ? "var(--text-primary)" : "var(--text-muted)"}
                    >
                      {point.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activePoint && (
            <div className="xl:col-span-4 kosly-surface p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[12px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Rincian Bulan
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold"
                    style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand-secondary)" }}
                  >
                    {activePoint.fullLabel}
                  </span>
                </div>

                <div>
                  <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                    Pemasukan terbayar
                  </span>
                  <p className="text-[24px] font-extrabold leading-tight tabular-nums mt-0.5">
                    {formatRupiah(activePoint.pemasukanTerbayar)}
                  </p>
                </div>

                <div
                  className="pt-3 border-t space-y-2 text-[13px] tabular-nums"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: "var(--text-muted)" }}>Target tagihan</span>
                    <span className="font-semibold">{formatRupiah(activePoint.targetTagihan)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: "var(--text-muted)" }}>Selisih belum masuk</span>
                    <span className="font-semibold">
                      {formatRupiah(Math.max(0, activePoint.targetTagihan - activePoint.pemasukanTerbayar))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: "var(--text-muted)" }}>Kamar lunas</span>
                    <span className="font-semibold">
                      {activePoint.jumlahTerbayar} dari {activePoint.totalTagihanCount} tagihan
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[13px] tabular-nums">
                  <span style={{ color: "var(--text-muted)" }}>Tingkat pelunasan</span>
                  <span className="font-bold" style={{ color: "var(--brand-secondary)" }}>
                    {activePoint.persenLunas}%
                  </span>
                </div>
                <div
                  className="h-2.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-card)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${activePoint.persenLunas}%`,
                      backgroundColor: "var(--brand-secondary)",
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
