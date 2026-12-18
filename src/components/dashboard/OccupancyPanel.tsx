"use client";

import React, { useMemo, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { InvoiceView, RoomRecord, RoomStatus } from "@/types/kosly";
import { StatusBadge } from "@/components/StatusBadge";
import { CheckCircleIcon, DoorIcon, WhatsAppIcon } from "@/components/Icons";

interface OccupancyPanelProps {
  rooms: RoomRecord[];
  decInvoices: InvoiceView[];
  isReadOnly: boolean;
  onRemindWhatsApp: (invoice: InvoiceView) => void;
  onMarkPaid: (invoice: InvoiceView) => void;
}

type RoomFilter = "semua" | RoomStatus;

export function OccupancyPanel({
  rooms,
  decInvoices,
  isReadOnly,
  onRemindWhatsApp,
  onMarkPaid,
}: OccupancyPanelProps) {
  const [filter, setFilter] = useState<RoomFilter>("semua");
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    () => rooms.find((r) => r.status === "terisi")?.id ?? rooms[0]?.id ?? null
  );

  const counts = useMemo(() => {
    const terisi = rooms.filter((r) => r.status === "terisi").length;
    const kosong = rooms.filter((r) => r.status === "kosong").length;
    const perawatan = rooms.filter((r) => r.status === "perawatan").length;
    const total = rooms.length;
    const occupancyPct = total > 0 ? Math.round((terisi / total) * 100) : 0;
    return { terisi, kosong, perawatan, total, occupancyPct };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    if (filter === "semua") return rooms;
    return rooms.filter((r) => r.status === filter);
  }, [rooms, filter]);

  const selectedRoom =
    rooms.find((r) => r.id === selectedRoomId) ??
    filteredRooms[0] ??
    rooms[0] ??
    null;

  const selectedRoomInvoice = useMemo(() => {
    if (!selectedRoom) return null;
    return decInvoices.find((inv) => inv.roomId === selectedRoom.id) ?? null;
  }, [selectedRoom, decInvoices]);

  // SVG Donut ring geometry
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(1, counts.total);
  const terisiDash = (counts.terisi / total) * circumference;
  const kosongDash = (counts.kosong / total) * circumference;
  const perawatanDash = (counts.perawatan / total) * circumference;

  return (
    <section
      className="kosly-card p-5 space-y-4"
      aria-labelledby="room-snapshot-heading"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="kosly-icon-badge mt-0.5">
            <DoorIcon className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="room-snapshot-heading"
              className="text-[20px] font-bold leading-snug"
            >
              Okupansi & Kondisi Kamar
            </h2>
            <p
              className="text-[13px] mt-0.5 tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              Klik kamar untuk melihat rincian harga dan status tagihan
            </p>
          </div>
        </div>
        <span
          className="text-[12px] font-semibold px-2.5 py-1 rounded-[8px] border tabular-nums shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-color)",
            color: "var(--text-muted)",
          }}
        >
          {counts.total}/40 maks
        </span>
      </div>

      {rooms.length === 0 ? (
        <div
          className="kosly-surface p-6 text-center text-[14px]"
          style={{ color: "var(--text-muted)" }}
        >
          Belum ada kamar yang ditambahkan.
        </div>
      ) : (
        <>
          {/* Donut Summary + Filter Pills */}
          <div className="kosly-surface p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative w-24 h-24 shrink-0 mx-auto sm:mx-0">
              <svg
                viewBox="0 0 108 108"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label={`Tingkat hunian ${counts.occupancyPct}%`}
              >
                <circle
                  cx="54"
                  cy="54"
                  r={radius}
                  fill="none"
                  stroke="var(--bg-card)"
                  strokeWidth="12"
                />
                {counts.terisi > 0 && (
                  <circle
                    cx="54"
                    cy="54"
                    r={radius}
                    fill="none"
                    stroke="var(--brand-secondary)"
                    strokeWidth="12"
                    strokeDasharray={`${terisiDash} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {counts.kosong > 0 && (
                  <circle
                    cx="54"
                    cy="54"
                    r={radius}
                    fill="none"
                    stroke="#A39E93"
                    strokeWidth="12"
                    strokeDasharray={`${kosongDash} ${circumference}`}
                    strokeDashoffset={-terisiDash}
                  />
                )}
                {counts.perawatan > 0 && (
                  <circle
                    cx="54"
                    cy="54"
                    r={radius}
                    fill="none"
                    stroke="#4B89C8"
                    strokeWidth="12"
                    strokeDasharray={`${perawatanDash} ${circumference}`}
                    strokeDashoffset={-(terisiDash + kosongDash)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[18px] font-extrabold leading-none tabular-nums">
                  {counts.occupancyPct}%
                </span>
                <span
                  className="text-[11px] mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Terisi
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter status kamar">
                {(
                  [
                    { key: "semua", label: `Semua (${counts.total})` },
                    { key: "terisi", label: `Terisi (${counts.terisi})` },
                    { key: "kosong", label: `Kosong (${counts.kosong})` },
                    { key: "perawatan", label: `Perawatan (${counts.perawatan})` },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(tab.key)}
                      className="min-h-[32px] px-2.5 rounded-[8px] border text-[12px] font-semibold cursor-pointer tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-card)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--brand-primary)"
                          : "var(--border-color)",
                        color: active
                          ? "var(--brand-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={{ color: "var(--text-muted)" }}>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: "var(--brand-secondary)" }}
                  />
                  <span>Terisi</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: "#A39E93" }}
                  />
                  <span>Kosong</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: "#4B89C8" }}
                  />
                  <span>Perawatan</span>
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Room Tile Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {filteredRooms.map((room) => {
              const isSelected = selectedRoom?.id === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedRoomId(room.id)}
                  className="kosly-interactive-surface p-2.5 flex flex-col justify-between gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
                  style={{
                    borderColor: isSelected
                      ? "var(--brand-primary)"
                      : undefined,
                    backgroundColor: isSelected ? "var(--bg-hover)" : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-[13px] font-bold tabular-nums">
                      {room.nomor}
                    </span>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {formatRupiah(room.harga).replace("Rp", "")}
                    </span>
                  </div>
                  {room.status === "terisi" && (
                    <StatusBadge variant="lunas" label="Terisi" />
                  )}
                  {room.status === "kosong" && (
                    <StatusBadge variant="kosong" label="Kosong" />
                  )}
                  {room.status === "perawatan" && (
                    <StatusBadge variant="perawatan" label="Perawatan" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Room Quick-Peek Detail */}
          {selectedRoom && (
            <div className="kosly-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] font-bold tabular-nums">
                      Kamar {selectedRoom.nomor}
                    </span>
                    {selectedRoom.status === "terisi" && (
                      <StatusBadge variant="lunas" label="Terisi" />
                    )}
                    {selectedRoom.status === "kosong" && (
                      <StatusBadge variant="kosong" label="Kosong" />
                    )}
                    {selectedRoom.status === "perawatan" && (
                      <StatusBadge variant="perawatan" label="Perawatan" />
                    )}
                  </div>
                  <p
                    className="text-[13px] mt-1 tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Tarif sewa: {formatRupiah(selectedRoom.harga)}/bulan
                    {selectedRoom.catatan ? ` · ${selectedRoom.catatan}` : ""}
                  </p>
                </div>
              </div>

              {selectedRoomInvoice ? (
                <div
                  className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <div className="text-[13px]">
                    <span style={{ color: "var(--text-muted)" }}>Penghuni: </span>
                    <span className="font-bold">
                      {selectedRoomInvoice.namaPenghuni}
                    </span>
                    <span style={{ color: "var(--text-muted)" }}>
                      {" "}
                      · Tagihan Des:{" "}
                    </span>
                    <span className="font-semibold">
                      {selectedRoomInvoice.status === "lunas"
                        ? "Lunas"
                        : selectedRoomInvoice.status === "terlambat"
                          ? `Terlambat ${selectedRoomInvoice.hariTerlambat} hari`
                          : "Belum bayar"}
                    </span>
                  </div>

                  {selectedRoomInvoice.status !== "lunas" && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onRemindWhatsApp(selectedRoomInvoice)}
                        className="kosly-btn-outline-sm"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>Tagih WA</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onMarkPaid(selectedRoomInvoice)}
                        className="kosly-btn-outline-sm"
                      >
                        <CheckCircleIcon className="w-3.5 h-3.5" />
                        <span>Tandai lunas</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p
                  className="text-[13px] pt-2 border-t"
                  style={{
                    borderColor: "var(--border-color)",
                    color: "var(--text-muted)",
                  }}
                >
                  {selectedRoom.status === "kosong"
                    ? "Kamar sedang kosong dan siap menerima penghuni baru."
                    : "Kamar sedang dalam perawatan sehingga tidak ditagihkan bulan ini."}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
