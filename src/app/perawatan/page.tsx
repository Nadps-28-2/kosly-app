"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { useKosly } from "@/context/KoslyContext";
import {
  formatDateID,
  formatRupiah,
} from "@/lib/format";
import { processKoslyImageUpload } from "@/lib/imageUpload";
import { MaintenanceNote, MaintenanceStatus } from "@/types/kosly";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { SearchInput } from "@/components/SearchInput";
import {
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  ImageIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  WrenchIcon,
  XIcon,
} from "@/components/Icons";

type StatusFilter = "semua" | MaintenanceStatus;

export default function PerawatanPage() {
  const {
    property,
    rooms,
    maintenanceNotes,
    isReadOnly,
    addMaintenanceNote,
    updateMaintenanceNote,
    deleteMaintenanceNote,
    updateMaintenanceStatus,
    showToast,
  } = useKosly();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("semua");
  const [locationFilter, setLocationFilter] = useState<string>("semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingNote, setEditingNote] = useState<MaintenanceNote | null>(null);
  const [deletingNote, setDeletingNote] = useState<MaintenanceNote | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<MaintenanceNote | null>(null);

  const counts = useMemo(() => {
    const dilaporkan = maintenanceNotes.filter(
      (n) => n.status === "dilaporkan"
    ).length;
    const diproses = maintenanceNotes.filter(
      (n) => n.status === "diproses"
    ).length;
    const selesai = maintenanceNotes.filter(
      (n) => n.status === "selesai"
    ).length;
    const totalBiaya = maintenanceNotes.reduce(
      (sum, n) => sum + (n.biaya ?? 0),
      0
    );
    return {
      total: maintenanceNotes.length,
      dilaporkan,
      diproses,
      selesai,
      totalBiaya,
    };
  }, [maintenanceNotes]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return maintenanceNotes.filter((n) => {
      if (statusFilter !== "semua" && n.status !== statusFilter) return false;
      if (locationFilter === "area_umum" && n.roomId !== null) return false;
      if (
        locationFilter !== "semua" &&
        locationFilter !== "area_umum" &&
        n.roomId !== locationFilter
      ) {
        return false;
      }
      if (!query) return true;
      return (
        n.judul.toLowerCase().includes(query) ||
        n.deskripsi.toLowerCase().includes(query) ||
        n.lokasiLabel.toLowerCase().includes(query)
      );
    });
  }, [maintenanceNotes, statusFilter, locationFilter, searchQuery]);

  const renderBadge = (status: MaintenanceStatus) => {
    if (status === "dilaporkan") {
      return <StatusBadge variant="jatuh_tempo" label="Dilaporkan" />;
    }
    if (status === "diproses") {
      return <StatusBadge variant="perawatan" label="Diproses" />;
    }
    return <StatusBadge variant="lunas" label="Selesai" />;
  };

  return (
    <div className="space-y-6">
      {/* Page Header: 1 primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Catatan Perawatan
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            Catatan kerusakan kamar dan area umum {property.namaKos} (diisi oleh pemilik kos)
          </p>
        </div>

        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            setEditingNote(null);
            setModalMode("add");
          }}
          className="kosly-btn-primary w-full sm:w-auto"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Catat Perawatan</span>
        </button>
      </div>

      <AccountStatusBanner />

      {/* 4 Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Ringkasan perawatan">
        <div className="kosly-surface p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="kosly-icon-badge">
              <WrenchIcon className="w-4 h-4" />
            </div>
            <span className="text-[11px] sm:text-[12px] font-semibold tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
              {counts.total} catatan
            </span>
          </div>
          <div>
            <span className="text-[12px] sm:text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total biaya tercatat
            </span>
            <p className="text-[18px] sm:text-[22px] font-extrabold tabular-nums truncate">
              {formatRupiah(counts.totalBiaya)}
            </p>
          </div>
        </div>

        <div className="kosly-surface p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div
              className="kosly-icon-badge"
              style={{
                backgroundColor: "var(--status-jatuh-tempo-bg)",
                color: "var(--status-jatuh-tempo-text)",
                borderColor: "var(--status-jatuh-tempo-border)",
              }}
            >
              <ClockIcon className="w-4 h-4" />
            </div>
            <div className="max-w-full overflow-hidden">
              <StatusBadge variant="jatuh_tempo" label="Dilaporkan" />
            </div>
          </div>
          <div>
            <span className="text-[12px] sm:text-[13px]" style={{ color: "var(--text-muted)" }}>
              Menunggu ditangani
            </span>
            <p className="text-[18px] sm:text-[22px] font-extrabold tabular-nums truncate">
              {counts.dilaporkan} laporan
            </p>
          </div>
        </div>

        <div className="kosly-surface p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="w-9 h-9 sm:w-[38px] sm:h-[38px] rounded-[10px] flex items-center justify-center border shrink-0" style={{ backgroundColor: "var(--status-perawatan-bg)", color: "var(--status-perawatan-text)", borderColor: "var(--status-perawatan-border)" }}>
              <ClockIcon className="w-4 h-4" />
            </div>
            <div className="max-w-full overflow-hidden">
              <StatusBadge variant="perawatan" label="Diproses" />
            </div>
          </div>
          <div>
            <span className="text-[12px] sm:text-[13px]" style={{ color: "var(--text-muted)" }}>
              Sedang dikerjakan
            </span>
            <p className="text-[18px] sm:text-[22px] font-extrabold tabular-nums truncate">
              {counts.diproses} pekerjaan
            </p>
          </div>
        </div>

        <div className="kosly-surface p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div
              className="kosly-icon-badge"
              style={{
                backgroundColor: "var(--status-lunas-bg)",
                color: "var(--status-lunas-text)",
                borderColor: "var(--status-lunas-border)",
              }}
            >
              <CheckCircleIcon className="w-4 h-4" />
            </div>
            <div className="max-w-full overflow-hidden">
              <StatusBadge variant="lunas" label="Selesai" />
            </div>
          </div>
          <div>
            <span className="text-[12px] sm:text-[13px]" style={{ color: "var(--text-muted)" }}>
              Selesai diperbaiki
            </span>
            <p className="text-[18px] sm:text-[22px] font-extrabold tabular-nums truncate">
              {counts.selesai} selesai
            </p>
          </div>
        </div>
      </section>

      {/* Filter & List Section */}
      <section className="kosly-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Filter status perawatan">
            {(
              [
                { key: "semua", label: `Semua (${counts.total})` },
                { key: "dilaporkan", label: `Dilaporkan (${counts.dilaporkan})` },
                { key: "diproses", label: `Diproses (${counts.diproses})` },
                { key: "selesai", label: `Selesai (${counts.selesai})` },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.key)}
                  className="min-h-[40px] px-3.5 rounded-[10px] border text-[13px] font-semibold cursor-pointer tabular-nums transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--brand-primary)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--brand-primary)"
                      : "var(--border-color)",
                    color: active ? "#FFFFFF" : "var(--text-muted)",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 w-full lg:w-[440px] shrink-0">
            <div className="sm:col-span-7">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari judul atau lokasi..."
                ariaLabel="Cari catatan perawatan"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                aria-label="Filter berdasarkan kamar atau area umum"
                className="kosly-input font-semibold"
              >
                <option value="semua">Semua lokasi</option>
                <option value="area_umum">Area Umum</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Kamar {r.nomor}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="kosly-surface p-8 text-center space-y-2">
            <WrenchIcon className="w-7 h-7 mx-auto opacity-70" />
            <p className="text-[16px] font-bold">
              Belum ada catatan perawatan yang cocok
            </p>
            <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              Gunakan tombol Catat Perawatan untuk mencatat kerusakan kamar atau area umum.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                className="kosly-interactive-surface p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className="px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold border"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-color)",
                      }}
                    >
                      {note.lokasiLabel}
                    </span>
                    <h3 className="text-[16px] font-bold">{note.judul}</h3>
                    {renderBadge(note.status)}
                  </div>

                  <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                    {note.deskripsi}
                  </p>

                  <div
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>Dilaporkan {formatDateID(note.tanggalDilaporkan)}</span>
                    <span>
                      Biaya:{" "}
                      {note.biaya != null && note.biaya > 0
                        ? formatRupiah(note.biaya)
                        : "Belum dicatat"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0" style={{ borderColor: "var(--border-color)" }}>
                  {note.fotoUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(note)}
                      className="kosly-btn-outline-sm"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Lihat foto</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => {
                      setEditingNote(note);
                      setModalMode("edit");
                    }}
                    className="kosly-btn-outline-sm"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                    <span>Ubah</span>
                  </button>

                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => setDeletingNote(note)}
                    className="kosly-btn-outline-sm"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>

                  {note.status === "dilaporkan" && (
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => updateMaintenanceStatus(note.id, "diproses")}
                      className="kosly-btn-outline-sm"
                    >
                      <ClockIcon className="w-3.5 h-3.5" />
                      <span>Mulai proses</span>
                    </button>
                  )}

                  {note.status !== "selesai" && (
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => updateMaintenanceStatus(note.id, "selesai")}
                      className="kosly-btn-outline-sm"
                    >
                      <CheckCircleIcon className="w-3.5 h-3.5" />
                      <span>Tandai selesai</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {modalMode && (
        <MaintenanceFormModal
          key={editingNote?.id ?? "new-maintenance"}
          mode={modalMode}
          note={editingNote}
          rooms={rooms}
          onSave={async (payload) => {
            if (modalMode === "add") {
              return addMaintenanceNote(payload);
            } else if (editingNote) {
              return updateMaintenanceNote(editingNote.id, payload);
            }
            return { ok: true };
          }}
          onClose={() => setModalMode(null)}
        />
      )}

      {deletingNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(4, 52, 44, 0.5)" }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-maintenance-title"
        >
          <div className="kosly-surface w-full max-w-md p-5 space-y-4">
            <div>
              <h2 id="delete-maintenance-title" className="text-[18px] font-bold">
                Hapus catatan perawatan?
              </h2>
              <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
                Catatan “{deletingNote.judul}” akan dihapus permanen.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingNote(null)}
                className="kosly-btn-outline"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting || isReadOnly}
                onClick={async () => {
                  setDeleting(true);
                  const result = await deleteMaintenanceNote(deletingNote.id);
                  setDeleting(false);
                  if (result.ok) {
                    setDeletingNote(null);
                  } else {
                    showToast({ title: "Gagal menghapus catatan", detail: result.error, tone: "warning" });
                  }
                }}
                className="kosly-btn-primary disabled:opacity-50"
                style={{ backgroundColor: "var(--status-terlambat-text)" }}
              >
                {deleting ? "Menghapus..." : "Hapus Catatan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhoto && previewPhoto.fotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(4, 52, 44, 0.5)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-preview-title"
        >
          <div className="kosly-surface w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="photo-preview-title" className="text-[18px] font-bold">
                  Foto Perawatan · {previewPhoto.lokasiLabel}
                </h2>
                <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  {previewPhoto.judul}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-2 rounded-[10px] border cursor-pointer"
                style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
                aria-label="Tutup pratinjau"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <Image
              src={previewPhoto.fotoUrl}
              alt={previewPhoto.judul}
              width={640}
              height={480}
              unoptimized
              className="w-full max-h-80 object-contain rounded-[10px] border"
              style={{ borderColor: "var(--border-color)" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function MaintenanceFormModal({
  mode,
  note,
  rooms,
  onSave,
  onClose,
}: {
  mode: "add" | "edit";
  note: MaintenanceNote | null;
  rooms: { id: string; nomor: string }[];
  onSave: (payload: {
    roomId: string | null;
    judul: string;
    deskripsi: string;
    tanggalDilaporkan: string;
    status: MaintenanceStatus;
    biaya: number | null;
    fotoUrl: string | null;
    fotoNama: string | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  const [roomId, setRoomId] = useState<string>(note?.roomId ?? "");
  const [judul, setJudul] = useState(note?.judul ?? "");
  const [deskripsi, setDeskripsi] = useState(note?.deskripsi ?? "");
  const [tanggalDilaporkan, setTanggalDilaporkan] = useState(
    note?.tanggalDilaporkan ?? new Date().toISOString().split("T")[0]
  );
  const [status, setStatus] = useState<MaintenanceStatus>(
    note?.status ?? "dilaporkan"
  );
  const [biaya, setBiaya] = useState(
    note?.biaya != null ? String(note.biaya) : ""
  );
  const [fotoUrl, setFotoUrl] = useState<string | null>(note?.fotoUrl ?? null);
  const [fotoNama, setFotoNama] = useState<string | null>(note?.fotoNama ?? null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, fileName } = await processKoslyImageUpload(file);
      setFotoUrl(dataUrl);
      setFotoNama(fileName);
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Foto gagal diproses."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBiaya = biaya.trim() === "" ? null : Math.max(0, Number(biaya) || 0);
    setSaveError(null);
    setSaving(true);
    try {
      const result = await onSave({
        roomId: roomId === "" ? null : roomId,
        judul,
        deskripsi,
        tanggalDilaporkan,
        status,
        biaya: parsedBiaya,
        fotoUrl,
        fotoNama,
      });
      if (!result.ok) {
        setSaveError(result.error || "Gagal menyimpan catatan perawatan.");
        return;
      }
      onClose();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Gagal menyimpan catatan perawatan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mnt-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <h2 id="mnt-modal-title" className="text-[20px] font-bold">
              {mode === "add" ? "Catat Kerusakan / Perawatan" : "Ubah Catatan Perawatan"}
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Pilih kamar tertentu atau Area Umum kos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] border cursor-pointer"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            aria-label="Tutup jendela"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {saveError && (
            <p className="text-[13px] font-medium" style={{ color: "var(--status-terlambat-text)" }}>
              {saveError}
            </p>
          )}
          <div>
            <label htmlFor="mnt-lokasi" className="block text-[14px] font-semibold mb-1.5">
              Lokasi
            </label>
            <select
              id="mnt-lokasi"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="kosly-input font-semibold"
            >
              <option value="">Area Umum</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Kamar {r.nomor}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mnt-judul" className="block text-[14px] font-semibold mb-1.5">
              Judul perbaikan
            </label>
            <input
              id="mnt-judul"
              type="text"
              placeholder="Misalnya: Keran wastafel bocor"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              required
              className="kosly-input"
            />
          </div>

          <div>
            <label htmlFor="mnt-desc" className="block text-[14px] font-semibold mb-1.5">
              Deskripsi
            </label>
            <textarea
              id="mnt-desc"
              rows={3}
              placeholder="Jelaskan kondisi kerusakan atau tindak lanjut"
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              required
              className="kosly-input resize-y py-2"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="mnt-tgl" className="block text-[14px] font-semibold mb-1.5">
                Tanggal dilaporkan
              </label>
              <input
                id="mnt-tgl"
                type="date"
                value={tanggalDilaporkan}
                onChange={(e) => setTanggalDilaporkan(e.target.value)}
                required
                className="kosly-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="mnt-status" className="block text-[14px] font-semibold mb-1.5">
                Status
              </label>
              <select
                id="mnt-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                className="kosly-input font-semibold"
              >
                <option value="dilaporkan">Dilaporkan</option>
                <option value="diproses">Diproses</option>
                <option value="selesai">Selesai</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mnt-biaya" className="block text-[14px] font-semibold mb-1.5">
              Biaya perbaikan dalam Rp (opsional)
            </label>
            <input
              id="mnt-biaya"
              type="number"
              min={0}
              step={5000}
              placeholder="Kosongkan jika belum diketahui"
              value={biaya}
              onChange={(e) => setBiaya(e.target.value)}
              className="kosly-input tabular-nums"
            />
          </div>

          <div>
            <span className="block text-[14px] font-semibold mb-1.5">
              Foto kondisi / nota perbaikan (opsional)
            </span>
            {!fotoUrl ? (
              <label
                className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-[12px] border border-dashed cursor-pointer text-center"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                <UploadIcon className="w-5 h-5" />
                <span className="text-[14px] font-semibold">Pilih foto JPG atau PNG</span>
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                  Maksimal 2 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="kosly-card p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold truncate">
                    {fotoNama ?? "Foto terlampir"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFotoUrl(null);
                      setFotoNama(null);
                    }}
                    className="kosly-btn-outline-sm"
                  >
                    Hapus foto
                  </button>
                </div>
                <Image
                  src={fotoUrl}
                  alt="Pratinjau foto perawatan"
                  width={420}
                  height={320}
                  unoptimized
                  className="w-full max-h-44 object-contain rounded-[10px] border"
                  style={{ borderColor: "var(--border-color)" }}
                />
              </div>
            )}
            {fileError && (
              <p className="text-[13px] mt-1 font-medium" style={{ color: "var(--status-terlambat-text)" }}>
                {fileError}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline">
              Batal
            </button>
            <button type="submit" disabled={saving} className="kosly-btn-primary disabled:opacity-50">
              {saving ? "Menyimpan..." : "Simpan Catatan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
