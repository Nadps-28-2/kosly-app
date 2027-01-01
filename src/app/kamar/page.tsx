"use client";

import React, { useMemo, useState } from "react";
import { MAX_ROOMS_LIMIT, useKosly } from "@/context/KoslyContext";
import {
  formatDateID,
  formatRupiah,
  REFERENCE_TODAY_WIB,
} from "@/lib/format";
import {
  LeaseDurationMonths,
  RoomRecord,
  RoomStatus,
  TenantRecord,
} from "@/types/kosly";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { SearchInput } from "@/components/SearchInput";
import { deriveRoomStatuses } from "@/lib/room-status";
import {
  addMonthsClampedToDate,
  billingCycleFromDuration,
  dueDateForCycle,
  dueDateForPeriod,
  getMoveInDueDay,
  getTenantDueDay,
} from "@/lib/due-date";
import {
  AlertTriangleIcon,
  DoorIcon,
  EditIcon,
  LogOutIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
  XIcon,
} from "@/components/Icons";

type PageTab = "kamar" | "penghuni";
type RoomFilter = "semua" | RoomStatus;
type TenantFilter = "aktif" | "keluar" | "semua";

export default function KamarPenghuniPage() {
  const {
    property,
    rooms: sourceRooms,
    tenants,
    maintenanceNotes,
    isReadOnly,
    isDataLoading,
    addRoom,
    updateRoom,
    deleteRoom,
    addTenant,
    updateTenant,
    deleteTenant,
    markTenantMovedOut,
  } = useKosly();
  const rooms = useMemo(
    () => deriveRoomStatuses(sourceRooms, tenants, maintenanceNotes),
    [sourceRooms, tenants, maintenanceNotes]
  );

  const [activeTab, setActiveTab] = useState<PageTab>("kamar");
  const [roomFilter, setRoomFilter] = useState<RoomFilter>("semua");
  const [tenantFilter, setTenantFilter] = useState<TenantFilter>("aktif");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [roomModalMode, setRoomModalMode] = useState<"add" | "edit" | null>(null);
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [tenantModalMode, setTenantModalMode] = useState<"add" | "edit" | null>(null);
  const [preselectedRoomId, setPreselectedRoomId] = useState<string>("");
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [movingOutTenant, setMovingOutTenant] = useState<TenantRecord | null>(null);

  const activeTenantByRoom = useMemo(() => {
    const map = new Map<string, TenantRecord>();
    tenants.forEach((t) => {
      if (!t.tglKeluar) map.set(t.roomId, t);
    });
    return map;
  }, [tenants]);

  const roomMap = useMemo(
    () => new Map(rooms.map((r) => [r.id, r])),
    [rooms]
  );

  const roomCounts = useMemo(() => {
    const terisi = rooms.filter((r) => r.status === "terisi").length;
    const kosong = rooms.filter((r) => r.status === "kosong").length;
    const perawatan = rooms.filter((r) => r.status === "perawatan").length;
    return { total: rooms.length, terisi, kosong, perawatan };
  }, [rooms]);

  const tenantCounts = useMemo(() => {
    const aktif = tenants.filter((t) => !t.tglKeluar).length;
    const keluar = tenants.filter((t) => Boolean(t.tglKeluar)).length;
    return { total: tenants.length, aktif, keluar };
  }, [tenants]);

  const emptyRooms = useMemo(
    () => rooms.filter((r) => r.status !== "perawatan" && !activeTenantByRoom.has(r.id)),
    [rooms, activeTenantByRoom]
  );

  const filteredRooms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      if (roomFilter !== "semua" && r.status !== roomFilter) return false;
      if (!query) return true;
      const tenant = activeTenantByRoom.get(r.id);
      return (
        r.nomor.toLowerCase().includes(query) ||
        (tenant?.nama.toLowerCase().includes(query) ?? false) ||
        (r.catatan?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [rooms, roomFilter, searchQuery, activeTenantByRoom]);

  const filteredTenants = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      const isOut = Boolean(t.tglKeluar);
      if (tenantFilter === "aktif" && isOut) return false;
      if (tenantFilter === "keluar" && !isOut) return false;
      if (!query) return true;
      const room = roomMap.get(t.roomId);
      return (
        t.nama.toLowerCase().includes(query) ||
        t.noWa.toLowerCase().includes(query) ||
        (room?.nomor.toLowerCase().includes(query) ?? false)
      );
    });
  }, [tenants, tenantFilter, searchQuery, roomMap]);

  const openAddRoom = () => {
    setEditingRoom(null);
    setRoomModalMode("add");
  };

  const openEditRoom = (room: RoomRecord) => {
    setEditingRoom(room);
    setRoomModalMode("edit");
  };

  const openAddTenant = (roomId?: string) => {
    setEditingTenant(null);
    setPreselectedRoomId(roomId ?? emptyRooms[0]?.id ?? "");
    setTenantModalMode("add");
  };

  const openEditTenant = (tenant: TenantRecord) => {
    setEditingTenant(tenant);
    setTenantModalMode("edit");
  };

  return (
    <div className="space-y-6">
      {/* Header: 1 primary CTA per screen */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Kamar & Penghuni
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            {property.namaKos} · Kapasitas {roomCounts.total} dari maksimal{" "}
            {MAX_ROOMS_LIMIT} kamar
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {activeTab === "kamar" ? (
            <>
              <button
                type="button"
                disabled={isReadOnly || isDataLoading || emptyRooms.length === 0}
                data-tour="add-tenant"
                onClick={() => openAddTenant()}
                className="kosly-btn-outline"
              >
                <UsersIcon className="w-4 h-4" />
                <span>Tambah Penghuni</span>
              </button>
              <button
                type="button"
                disabled={isReadOnly || isDataLoading}
                data-tour="add-room"
                onClick={openAddRoom}
                className="kosly-btn-primary"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Tambah Kamar</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isReadOnly || isDataLoading}
                data-tour="add-room"
                onClick={openAddRoom}
                className="kosly-btn-outline"
              >
                <DoorIcon className="w-4 h-4" />
                <span>Tambah Kamar</span>
              </button>
              <button
                type="button"
                disabled={isReadOnly || isDataLoading}
                data-tour="add-tenant"
                onClick={() => openAddTenant()}
                className="kosly-btn-primary"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Tambah Penghuni</span>
              </button>
            </>
          )}
        </div>
      </div>

      <AccountStatusBanner />

      {/* 4 Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Ringkasan kamar dan penghuni">
        <div className="kosly-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="kosly-icon-badge">
              <DoorIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              Maks {MAX_ROOMS_LIMIT}
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total kamar
            </span>
            <p className="text-[22px] font-extrabold tabular-nums">
              {roomCounts.total} kamar
            </p>
          </div>
        </div>

        <div className="kosly-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="kosly-icon-badge">
              <UsersIcon className="w-4 h-4" />
            </div>
            <StatusBadge variant="lunas" label="Terisi" />
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Penghuni aktif
            </span>
            <p className="text-[22px] font-extrabold tabular-nums">
              {tenantCounts.aktif} orang
            </p>
          </div>
        </div>

        <div className="kosly-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge variant="kosong" label="Kosong" />
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Kamar siap huni
            </span>
            <p className="text-[22px] font-extrabold tabular-nums">
              {roomCounts.kosong} kamar
            </p>
          </div>
        </div>

        <div className="kosly-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge variant="perawatan" label="Perawatan" />
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Sedang diperbaiki
            </span>
            <p className="text-[22px] font-extrabold tabular-nums">
              {roomCounts.perawatan} kamar
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Card with Section Tabs & Proportional Toolbar */}
      <section className="kosly-card p-4 sm:p-5 space-y-4">
        {/* Primary View Tabs */}
        <div
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div className="flex items-center gap-2" role="tablist" aria-label="Pilih tampilan data">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "kamar"}
              onClick={() => {
                setActiveTab("kamar");
                setSearchQuery("");
              }}
              className="min-h-[40px] px-4 rounded-[10px] border text-[14px] font-semibold cursor-pointer tabular-nums transition-colors"
              style={{
                backgroundColor:
                  activeTab === "kamar"
                    ? "var(--brand-primary)"
                    : "var(--bg-surface)",
                borderColor:
                  activeTab === "kamar"
                    ? "var(--brand-primary)"
                    : "var(--border-color)",
                color: activeTab === "kamar" ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              Daftar Kamar ({roomCounts.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "penghuni"}
              onClick={() => {
                setActiveTab("penghuni");
                setSearchQuery("");
              }}
              className="min-h-[40px] px-4 rounded-[10px] border text-[14px] font-semibold cursor-pointer tabular-nums transition-colors"
              style={{
                backgroundColor:
                  activeTab === "penghuni"
                    ? "var(--brand-primary)"
                    : "var(--bg-surface)",
                borderColor:
                  activeTab === "penghuni"
                    ? "var(--brand-primary)"
                    : "var(--border-color)",
                color:
                  activeTab === "penghuni" ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              Penghuni ({tenantCounts.aktif} aktif)
            </button>
          </div>

          <div className="w-full sm:w-72">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={
                activeTab === "kamar"
                  ? "Cari nomor kamar atau penghuni..."
                  : "Cari nama, WhatsApp, atau kamar..."
              }
              ariaLabel="Cari kamar atau penghuni"
            />
          </div>
        </div>

        {/* Secondary Filter Pills */}
        {activeTab === "kamar" ? (
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { key: "semua", label: `Semua (${roomCounts.total})` },
                { key: "terisi", label: `Terisi (${roomCounts.terisi})` },
                { key: "kosong", label: `Kosong (${roomCounts.kosong})` },
                { key: "perawatan", label: `Perawatan (${roomCounts.perawatan})` },
              ] as const
            ).map((f) => {
              const active = roomFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setRoomFilter(f.key)}
                  className="min-h-[36px] px-3 rounded-[10px] border text-[13px] font-semibold cursor-pointer tabular-nums"
                  style={{
                    backgroundColor: active
                      ? "var(--brand-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--brand-secondary)"
                      : "var(--border-color)",
                    color: active
                      ? "var(--brand-secondary)"
                      : "var(--text-muted)",
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { key: "aktif", label: `Penghuni Aktif (${tenantCounts.aktif})` },
                { key: "keluar", label: `Riwayat Keluar (${tenantCounts.keluar})` },
                { key: "semua", label: `Semua (${tenantCounts.total})` },
              ] as const
            ).map((f) => {
              const active = tenantFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTenantFilter(f.key)}
                  className="min-h-[36px] px-3 rounded-[10px] border text-[13px] font-semibold cursor-pointer tabular-nums"
                  style={{
                    backgroundColor: active
                      ? "var(--brand-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--brand-secondary)"
                      : "var(--border-color)",
                    color: active
                      ? "var(--brand-secondary)"
                      : "var(--text-muted)",
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Tab 1: Rooms Grid */}
        {activeTab === "kamar" && (
          <>
            {filteredRooms.length === 0 ? (
              <div className="kosly-surface p-8 text-center space-y-3">
                <DoorIcon className="w-7 h-7 mx-auto opacity-70" />
                <p className="text-[16px] font-bold">
                  {rooms.length === 0 ? "Belum ada data kamar" : "Tidak ada kamar yang cocok dengan filter"}
                </p>
                <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                  {rooms.length === 0
                    ? "Mulai dengan menambahkan kamar pertama Anda untuk mencatat unit kos."
                    : "Coba ubah filter status atau kata kunci pencarian Anda."}
                </p>
                {rooms.length === 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={openAddRoom}
                      className="kosly-btn-primary"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>Tambah Kamar Pertama</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredRooms.map((room) => {
                  const occupant = activeTenantByRoom.get(room.id);
                  return (
                    <div
                      key={room.id}
                      className="kosly-interactive-surface p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[18px] font-extrabold tabular-nums">
                            Kamar {room.nomor}
                          </span>
                          {room.status === "terisi" && (
                            <StatusBadge variant="lunas" label="Terisi" />
                          )}
                          {room.status === "kosong" && (
                            <StatusBadge variant="kosong" label="Kosong" />
                          )}
                          {room.status === "perawatan" && (
                            <StatusBadge variant="perawatan" label="Perawatan" />
                          )}
                        </div>

                        <p className="text-[16px] font-bold tabular-nums">
                          {formatRupiah(room.harga)}
                          <span className="text-[13px] font-normal" style={{ color: "var(--text-muted)" }}>
                            /bulan
                          </span>
                        </p>

                        {occupant ? (
                          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                            Penghuni:{" "}
                            <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                              {occupant.nama}
                            </span>{" "}
                            · Jatuh tempo tgl {getTenantDueDay(occupant, property)}
                          </p>
                        ) : (
                          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                            {room.status === "kosong"
                              ? "Belum ada penghuni aktif"
                              : "Tidak tersedia sementara (perawatan)"}
                          </p>
                        )}

                        {room.catatan && (
                          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                            Catatan: {room.catatan}
                          </p>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-2 pt-2 border-t"
                        style={{ borderColor: "var(--border-color)" }}
                      >
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => openEditRoom(room)}
                          className="kosly-btn-outline-sm flex-1"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                          <span>Ubah</span>
                        </button>
                        {room.status === "kosong" && !occupant && (
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => openAddTenant(room.id)}
                            className="kosly-btn-outline-sm flex-1"
                          >
                            <UsersIcon className="w-3.5 h-3.5" />
                            <span>Isi penghuni</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Tab 2: Tenants Table / Cards */}
        {activeTab === "penghuni" && (
          <>
            {filteredTenants.length === 0 ? (
              <div className="kosly-surface p-8 text-center space-y-3">
                <UsersIcon className="w-7 h-7 mx-auto opacity-70" />
                <p className="text-[16px] font-bold">
                  {tenants.length === 0 ? "Belum ada data penghuni" : "Tidak ada penghuni yang cocok dengan filter"}
                </p>
                <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                  {tenants.length === 0
                    ? "Tambahkan penghuni ke kamar kos Anda untuk mulai melacak pembayaran sewa."
                    : "Coba ubah filter status atau kata kunci pencarian Anda."}
                </p>
                {tenants.length === 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={isReadOnly || isDataLoading || emptyRooms.length === 0}
                      onClick={() => openAddTenant()}
                      className="kosly-btn-primary"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>Tambah Penghuni</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto kosly-surface">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr
                        className="border-b text-[13px]"
                        style={{
                          borderColor: "var(--border-color)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <th className="py-3 px-4 font-semibold">Penghuni</th>
                        <th className="py-3 px-4 font-semibold">Kamar</th>
                        <th className="py-3 px-4 font-semibold">Tanggal Masuk</th>
                        <th className="py-3 px-4 font-semibold">Jatuh Tempo</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTenants.map((tenant) => {
                        const room = roomMap.get(tenant.roomId);
                        const isOut = Boolean(tenant.tglKeluar);
                        return (
                          <tr
                            key={tenant.id}
                            className="border-b last:border-b-0 transition-colors hover:bg-[var(--bg-subtle)]"
                            style={{ borderColor: "var(--border-color)" }}
                          >
                            <td className="py-3.5 px-4 align-top">
                              <p className="text-[15px] font-bold">{tenant.nama}</p>
                              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                                {tenant.noWa}
                              </p>
                              {tenant.catatan && (
                                <p className="text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                                  {tenant.catatan}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <span
                                className="px-2.5 py-0.5 rounded-[8px] text-[13px] font-bold border"
                                style={{
                                  backgroundColor: "var(--bg-card)",
                                  borderColor: "var(--border-color)",
                                }}
                              >
                                {room?.nomor ?? "-"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 align-top text-[14px]">
                              {formatDateID(tenant.tglMasuk)}
                            </td>
                            <td className="py-3.5 px-4 align-top text-[14px]">
                              Setiap tanggal {getTenantDueDay(tenant, property)}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              {isOut ? (
                                <StatusBadge
                                  variant="kosong"
                                  label={`Keluar ${formatDateID(tenant.tglKeluar!)}`}
                                />
                              ) : (
                                <StatusBadge variant="lunas" label="Aktif" />
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <div className="flex items-center justify-end gap-2">
                                {!isOut && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isReadOnly}
                                      onClick={() => openEditTenant(tenant)}
                                      className="kosly-btn-outline-sm"
                                    >
                                      <EditIcon className="w-3.5 h-3.5" />
                                      <span>Ubah</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isReadOnly}
                                      onClick={() => setMovingOutTenant(tenant)}
                                      className="kosly-btn-outline-sm"
                                    >
                                      <LogOutIcon className="w-3.5 h-3.5" />
                                      <span>Tandai keluar</span>
                                    </button>
                                  </>
                                )}
                                {isOut && (
                                  <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                                    Riwayat tersimpan
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-3.5">
                  {filteredTenants.map((tenant) => {
                    const room = roomMap.get(tenant.roomId);
                    const isOut = Boolean(tenant.tglKeluar);
                    return (
                      <div key={tenant.id} className="kosly-surface p-4.5 space-y-3.5 rounded-[14px] border shadow-xs" style={{ borderColor: "var(--border-color)" }}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[16px] font-extrabold">{tenant.nama}</p>
                            <p className="text-[13px] font-medium mt-0.5" style={{ color: "var(--text-muted)" }}>
                              Kamar {room?.nomor ?? "-"} · {tenant.noWa}
                            </p>
                          </div>
                          {isOut ? (
                            <StatusBadge variant="kosong" label="Keluar" />
                          ) : (
                            <StatusBadge variant="lunas" label="Aktif" />
                          )}
                        </div>
                        <div className="text-[13px] tabular-nums space-y-1 py-2 border-y" style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}>
                          <p className="flex justify-between"><span>Tanggal Masuk:</span> <span className="font-semibold text-slate-900 dark:text-white">{formatDateID(tenant.tglMasuk)}</span></p>
                          <p className="flex justify-between"><span>Jatuh Tempo:</span> <span className="font-semibold text-slate-900 dark:text-white">Setiap tanggal {getTenantDueDay(tenant, property)}</span></p>
                          {isOut && tenant.tglKeluar && (
                            <p className="flex justify-between"><span>Tanggal Keluar:</span> <span className="font-semibold text-slate-900 dark:text-white">{formatDateID(tenant.tglKeluar)}</span></p>
                          )}
                          {tenant.catatan && (
                            <p className="pt-1 text-[12px] italic" style={{ color: "var(--text-muted)" }}>Catatan: {tenant.catatan}</p>
                          )}
                        </div>
                        {!isOut && (
                          <div className="flex gap-2.5 pt-1">
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => openEditTenant(tenant)}
                              className="kosly-btn-outline-sm flex-1 min-h-[40px] justify-center"
                            >
                              <EditIcon className="w-4 h-4" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => setMovingOutTenant(tenant)}
                              className="kosly-btn-outline-sm flex-1 min-h-[40px] justify-center"
                            >
                              <LogOutIcon className="w-4 h-4" />
                              <span>Tandai keluar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </section>

      {/* Modals */}
      {roomModalMode && (
        <RoomFormModal
          key={editingRoom?.id ?? "new-room"}
          mode={roomModalMode}
          room={editingRoom}
          totalRooms={rooms.length}
          hasActiveTenant={
            editingRoom ? activeTenantByRoom.has(editingRoom.id) : false
          }
          isDataLoading={isDataLoading}
          onAdd={addRoom}
          onUpdate={updateRoom}
          onDelete={deleteRoom}
          onClose={() => setRoomModalMode(null)}
        />
      )}

      {tenantModalMode && (
        <TenantFormModal
          key={editingTenant?.id ?? `new-tenant-${preselectedRoomId}`}
          mode={tenantModalMode}
          tenant={editingTenant}
          emptyRooms={emptyRooms}
          defaultRoomId={preselectedRoomId}
          defaultDueDay={property.tanggalJatuhTempoDefault ?? 10}
          dueMode={property.modeJatuhTempo ?? "serentak"}
          isDataLoading={isDataLoading}
          roomMap={roomMap}
          onAdd={addTenant}
          onUpdate={updateTenant}
          onDelete={deleteTenant}
          onClose={() => setTenantModalMode(null)}
        />
      )}

      {movingOutTenant && (
        <MoveOutModal
          key={movingOutTenant.id}
          tenant={movingOutTenant}
          roomNumber={roomMap.get(movingOutTenant.roomId)?.nomor ?? "-"}
          onConfirm={(tgl) => {
            markTenantMovedOut(movingOutTenant.id, tgl);
            setMovingOutTenant(null);
          }}
          onClose={() => setMovingOutTenant(null)}
        />
      )}
    </div>
  );
}

function RoomFormModal({
  mode,
  room,
  totalRooms,
  hasActiveTenant,
  isDataLoading,
  onAdd,
  onUpdate,
  onDelete,
  onClose,
}: {
  mode: "add" | "edit";
  room: RoomRecord | null;
  totalRooms: number;
  hasActiveTenant: boolean;
  isDataLoading: boolean;
  onAdd: (payload: {
    nomor: string;
    harga: number;
    status: RoomStatus;
    catatan?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdate: (
    roomId: string,
    payload: Partial<{
      nomor: string;
      harga: number;
      status: RoomStatus;
      catatan?: string;
    }>
  ) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (roomId: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  const [nomor, setNomor] = useState(room?.nomor ?? "");
  const [harga, setHarga] = useState(String(room?.harga ?? 950000));
  const [status, setStatus] = useState<RoomStatus>(room?.status ?? "kosong");
  const [catatan, setCatatan] = useState(room?.catatan ?? "");
  const [error, setError] = useState<string | null>(
    mode === "add" && totalRooms >= MAX_ROOMS_LIMIT
      ? "Batas maksimal 40 kamar per akun sudah tercapai. Hapus kamar lain jika ingin menambah kamar baru."
      : null
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedNomor = nomor.trim();
    if (!trimmedNomor) {
      setError("Nomor atau nama kamar tidak boleh kosong.");
      return;
    }

    const parsedHarga = Number(harga);
    if (isNaN(parsedHarga) || parsedHarga < 0) {
      setError("Harga sewa tidak boleh bernilai negatif atau kosong.");
      return;
    }

    if (mode === "add") {
      setSaving(true);
      try {
        const res = await onAdd({
          nomor: trimmedNomor,
          harga: parsedHarga,
          status,
          catatan: catatan.trim(),
        });
        if (!res.ok) {
          setError(res.error ?? "Gagal menambah kamar.");
          return;
        }
        window.dispatchEvent(new Event("kosly:onboarding-room-saved"));
        onClose();
      } finally {
        setSaving(false);
      }
    } else if (room) {
      setSaving(true);
      try {
        const result = await onUpdate(room.id, {
        nomor: trimmedNomor,
        harga: parsedHarga,
        status: hasActiveTenant ? "terisi" : status,
        catatan: catatan.trim(),
      });
        if (!result.ok) {
          setError(result.error ?? "Gagal memperbarui kamar.");
          return;
        }
        onClose();
      } finally {
        setSaving(false);
      }
    }
  };

  const handleDelete = async () => {
    if (!room) return;
    setSaving(true);
    let res;
    try {
      res = await onDelete(room.id);
    } finally {
      setSaving(false);
    }
    if (!res.ok) {
      setError(res.error ?? "Kamar tidak dapat dihapus.");
      return;
    }
    onClose();
  };

  return (
    <div
      data-tour-scope="room-form"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <h2 id="room-modal-title" className="text-[20px] font-bold">
              {mode === "add" ? "Tambah Kamar Baru" : `Ubah Kamar ${room?.nomor}`}
            </h2>
            <p className="text-[13px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
              Saat ini {totalRooms} dari batas maksimal {MAX_ROOMS_LIMIT} kamar.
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
          {error && (
            <div
              className="p-3.5 rounded-[10px] border flex items-start gap-2.5 text-[13px] font-medium"
              style={{
                backgroundColor: "var(--status-terlambat-bg)",
                borderColor: "var(--status-terlambat-border)",
                color: "var(--status-terlambat-text)",
              }}
            >
              <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="room-nomor" className="block text-[14px] font-semibold mb-1.5">
              Nomor / nama kamar
            </label>
            <input
              id="room-nomor"
              type="text"
              placeholder="Misalnya: B-09 atau Anggrek 1"
              value={nomor}
              onChange={(e) => setNomor(e.target.value)}
              required
              className="kosly-input"
            />
          </div>

          <div>
            <label htmlFor="room-harga" className="block text-[14px] font-semibold mb-1.5">
              Harga sewa per bulan (Rp)
            </label>
            <input
              id="room-harga"
              type="number"
              min={0}
              step={10000}
              value={harga}
              onChange={(e) => setHarga(e.target.value)}
              required
              className="kosly-input tabular-nums"
            />
          </div>

          {!hasActiveTenant && (
            <div>
              <label htmlFor="room-status" className="block text-[14px] font-semibold mb-1.5">
                Status kamar
              </label>
              <select
                id="room-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as RoomStatus)}
                className="kosly-input font-semibold"
              >
                <option value="kosong">Kosong (siap huni)</option>
                <option value="perawatan">Perawatan</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="room-catatan" className="block text-[14px] font-semibold mb-1.5">
              Catatan (opsional)
            </label>
            <input
              id="room-catatan"
              type="text"
              placeholder="Misalnya: AC + kamar mandi dalam"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="kosly-input"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
            {mode === "edit" && !hasActiveTenant ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="kosly-btn-outline"
                style={{ color: "var(--status-terlambat-text)" }}
              >
                <TrashIcon className="w-4 h-4" />
                <span>Hapus Kamar</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button type="button" onClick={onClose} className="kosly-btn-outline">
                Batal
              </button>
              <button type="submit" data-tour="save-room" disabled={saving || isDataLoading} className="kosly-btn-primary disabled:opacity-50">
                {saving ? "Menyimpan..." : mode === "add" ? "Simpan Kamar" : "Simpan Perubahan"}
              </button>
            </div>
          </div>
          {confirmDelete && room && (
            <div className="sm:col-span-2 rounded-[10px] border p-3 space-y-3" style={{ borderColor: "var(--status-terlambat-border)" }}>
              <p className="text-[13px]" style={{ color: "var(--status-terlambat-text)" }}>
                Hapus kamar {room.nomor}? Penghapusan akan ditolak jika kamar masih memiliki penghuni atau riwayat tagihan/perawatan.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmDelete(false)} className="kosly-btn-outline">
                  Batal
                </button>
                <button type="button" onClick={handleDelete} disabled={saving} className="kosly-btn-primary disabled:opacity-50" style={{ backgroundColor: "var(--status-terlambat-text)" }}>
                  {saving ? "Menghapus..." : "Ya, Hapus Kamar"}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

function TenantFormModal({
  mode,
  tenant,
  emptyRooms,
  defaultRoomId,
  defaultDueDay,
  dueMode,
  isDataLoading,
  roomMap,
  onAdd,
  onUpdate,
  onDelete,
  onClose,
}: {
  mode: "add" | "edit";
  tenant: TenantRecord | null;
  emptyRooms: RoomRecord[];
  defaultRoomId: string;
  defaultDueDay: number;
  dueMode: "serentak" | "tanggal_masuk";
  isDataLoading: boolean;
  roomMap: Map<string, RoomRecord>;
  onAdd: (payload: {
    roomId: string;
    nama: string;
    noWa: string;
    tglMasuk: string;
    hariJatuhTempo: number;
    durasiSewaDefault: LeaseDurationMonths;
    catatan?: string;
    buatTagihanAwal?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdate: (
    tenantId: string,
    payload: Partial<{
      nama: string;
      noWa: string;
      tglMasuk: string;
      hariJatuhTempo: number;
      durasiSewaDefault: LeaseDurationMonths;
      catatan?: string;
    }>
  ) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (tenantId: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  const [roomId, setRoomId] = useState(
    tenant?.roomId ?? (defaultRoomId || emptyRooms[0]?.id || "")
  );
  const selectedRoomId = mode === "add"
    ? emptyRooms.find((room) => room.id === roomId)?.id ??
      emptyRooms.find((room) => room.id === defaultRoomId)?.id ??
      emptyRooms[0]?.id ??
      ""
    : roomId;
  const [nama, setNama] = useState(tenant?.nama ?? "");
  const [noWa, setNoWa] = useState(tenant?.noWa ?? "");
  const [tglMasuk, setTglMasuk] = useState(() =>
    tenant?.tglMasuk ?? new Date().toISOString().split("T")[0]
  );
  const [durasiSewaDefault, setDurasiSewaDefault] = useState<LeaseDurationMonths>(
    tenant?.durasiSewaDefault ?? 1
  );
  const [catatan, setCatatan] = useState(tenant?.catatan ?? "");
  const [buatTagihanAwal, setBuatTagihanAwal] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const validMoveInDate = /^\d{4}-\d{2}-\d{2}$/.test(tglMasuk);
  const initialDueDate = validMoveInDate
    ? dueMode === "tanggal_masuk"
      ? tenant && tglMasuk === tenant.tglMasuk
        ? dueDateForCycle(
            tglMasuk.slice(0, 7),
            getTenantDueDay(tenant, { modeJatuhTempo: dueMode, tanggalJatuhTempoDefault: defaultDueDay }),
            billingCycleFromDuration(durasiSewaDefault)
          )
        : addMonthsClampedToDate(tglMasuk, durasiSewaDefault)
      : (() => {
          const currentMonthDue = dueDateForPeriod(tglMasuk.slice(0, 7), defaultDueDay);
          return currentMonthDue < tglMasuk
            ? dueDateForCycle(tglMasuk.slice(0, 7), defaultDueDay, "bulanan")
            : currentMonthDue;
        })()
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedNama = nama.trim();
    if (!trimmedNama) {
      setError("Nama lengkap penghuni tidak boleh kosong.");
      return;
    }

    const trimmedNoWa = noWa.trim();
    if (!trimmedNoWa) {
      setError("Nomor WhatsApp tidak boleh kosong.");
      return;
    }

    if (isDataLoading) {
      setError("Data kamar masih disinkronkan. Tunggu sebentar lalu coba lagi.");
      return;
    }

    if (mode === "add" && !emptyRooms.some((room) => room.id === selectedRoomId)) {
      setError(
        emptyRooms.length === 0
          ? "Belum ada kamar kosong yang tersedia. Tambahkan atau kosongkan kamar terlebih dahulu."
          : "Pilihan kamar sudah berubah. Pilih kembali kamar kosong dari daftar terbaru."
      );
      return;
    }

    const parsedDue = getMoveInDueDay(tglMasuk);

    if (mode === "add") {
      setSaving(true);
      try {
        const res = await onAdd({
          roomId: selectedRoomId,
          nama: trimmedNama,
          noWa: trimmedNoWa,
          tglMasuk,
          hariJatuhTempo: parsedDue,
          durasiSewaDefault,
          catatan: catatan.trim(),
          buatTagihanAwal,
        });
        if (!res.ok) {
          setError(res.error ?? "Gagal menambah penghuni.");
          return;
        }
        window.dispatchEvent(new Event("kosly:onboarding-tenant-saved"));
        onClose();
      } finally {
        setSaving(false);
      }
    } else if (tenant) {
      setSaving(true);
      try {
        const result = await onUpdate(tenant.id, {
          nama: trimmedNama,
          noWa: trimmedNoWa,
          tglMasuk,
          hariJatuhTempo: parsedDue,
          durasiSewaDefault,
          catatan: catatan.trim(),
        });
        if (!result.ok) {
          setError(result.error ?? "Gagal memperbarui penghuni.");
          return;
        }
        onClose();
      } finally {
        setSaving(false);
      }
    }
  };

  const handleDelete = async () => {
    if (!tenant) return;
    setSaving(true);
    try {
      const result = await onDelete(tenant.id);
      if (!result.ok) {
        setError(result.error ?? "Penghuni tidak dapat dihapus.");
        setConfirmDelete(false);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-tour-scope="tenant-form"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tenant-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <h2 id="tenant-modal-title" className="text-[20px] font-bold">
              {mode === "add" ? "Tambah Penghuni" : `Ubah Data ${tenant?.nama}`}
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Satu kamar ditempati satu penghuni aktif pada satu waktu.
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
          {error && (
            <div
              className="p-3 rounded-[10px] border text-[13px] font-medium"
              style={{
                backgroundColor: "var(--status-terlambat-bg)",
                borderColor: "var(--status-terlambat-border)",
                color: "var(--status-terlambat-text)",
              }}
            >
              {error}
            </div>
          )}

          {mode === "add" ? (
            <div>
              <label htmlFor="tenant-room" className="block text-[14px] font-semibold mb-1.5">
                Pilih kamar kosong
              </label>
              {saving ? null : emptyRooms.length === 0 ? (
                <p className="text-[13px]" style={{ color: "var(--status-terlambat-text)" }}>
                  {isDataLoading
                    ? "Daftar kamar sedang disinkronkan. Tunggu sebentar."
                    : "Semua kamar sedang terisi atau dalam perawatan. Tambah kamar kosong terlebih dahulu."}
                </p>
              ) : (
                <select
                  id="tenant-room"
                  value={selectedRoomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  required
                  className="kosly-input font-semibold"
                >
                  {emptyRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      Kamar {r.nomor} ({formatRupiah(r.harga)}/bulan)
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div className="kosly-card p-3 text-[14px]">
              Kamar ditempati:{" "}
              <span className="font-bold">
                Kamar {tenant ? roomMap.get(tenant.roomId)?.nomor ?? "-" : "-"}
              </span>
            </div>
          )}

          <div>
            <label htmlFor="tenant-nama" className="block text-[14px] font-semibold mb-1.5">
              Nama lengkap penghuni
            </label>
            <input
              id="tenant-nama"
              type="text"
              placeholder="Misalnya: Bagus Setiawan"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              required
              className="kosly-input"
            />
          </div>

          <div>
            <label htmlFor="tenant-wa" className="block text-[14px] font-semibold mb-1.5">
              Nomor WhatsApp
            </label>
            <input
              id="tenant-wa"
              type="tel"
              placeholder="Misalnya: 081234567890"
              value={noWa}
              onChange={(e) => setNoWa(e.target.value)}
              required
              className="kosly-input tabular-nums"
            />
          </div>

          {mode === "edit" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="tenant-masuk" className="block text-[14px] font-semibold mb-1.5">
                  Tanggal masuk
                </label>
                <input
                  id="tenant-masuk"
                  type="date"
                  value={tglMasuk}
                  onChange={(e) => setTglMasuk(e.target.value)}
                  required
                  className="kosly-input tabular-nums"
                />
              </div>

            </div>
          ) : (
            <div>
              <label htmlFor="tenant-masuk" className="block text-[14px] font-semibold mb-1.5">
                Tanggal masuk
              </label>
              <input
                id="tenant-masuk"
                type="date"
                value={tglMasuk}
                onChange={(e) => setTglMasuk(e.target.value)}
                required
                className="kosly-input tabular-nums"
              />
            </div>
          )}

          <div>
            <label htmlFor="tenant-lease-duration" className="block text-[14px] font-semibold mb-1.5">
              Durasi sewa default
            </label>
            <select
              id="tenant-lease-duration"
              value={durasiSewaDefault}
              onChange={(e) => setDurasiSewaDefault(Number(e.target.value) as LeaseDurationMonths)}
              className="kosly-input"
            >
              <option value={1}>1 bulan</option>
              <option value={3}>3 bulan</option>
              <option value={6}>6 bulan</option>
              <option value={12}>12 bulan</option>
            </select>
            <p className="mt-1 text-[12px]" style={{ color: "var(--text-muted)" }}>
              Menjadi siklus awal saat membuat atau generate tagihan. Tagihan yang sudah terbit tidak berubah.
            </p>
          </div>

          <div className="kosly-card p-3 text-[13px]">
            <p className="font-semibold">
              Jatuh tempo awal: {initialDueDate ? formatDateID(initialDueDate) : "Pilih tanggal masuk"}
            </p>
            <p className="mt-1" style={{ color: "var(--text-muted)" }}>
              {dueMode === "serentak"
                ? `Mengikuti due-day properti (${defaultDueDay}); durasi mengatur kelipatan siklus tagihan.`
                : tenant && tglMasuk === tenant.tglMasuk
                  ? `Mengikuti tanggal masuk + ${durasiSewaDefault} bulan. Due-day penghuni lama tetap dipertahankan sebagai fallback.`
                  : `Dihitung dari tanggal masuk + ${durasiSewaDefault} bulan; tanggal akhir bulan disesuaikan bila perlu.`}
            </p>
          </div>
          <div>
            <label htmlFor="tenant-catatan" className="block text-[14px] font-semibold mb-1.5">
              Catatan (opsional)
            </label>
            <input
              id="tenant-catatan"
              type="text"
              placeholder="Misalnya: Mahasiswa UGM, bawa motor"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="kosly-input"
            />
          </div>

          {mode === "add" && emptyRooms.length > 0 && (
            <label className="flex items-center gap-2.5 text-[14px] cursor-pointer">
              <input
                type="checkbox"
                checked={buatTagihanAwal}
                onChange={(e) => setBuatTagihanAwal(e.target.checked)}
                className="w-4 h-4 accent-[#0F6E56]"
              />
              <span>Buat tagihan bulan Desember 2026 sekarang</span>
            </label>
          )}

          {confirmDelete && tenant && (
            <div className="rounded-[10px] border p-3 space-y-2" style={{ borderColor: "var(--status-terlambat-border)" }}>
              <p className="text-[13px]" style={{ color: "var(--status-terlambat-text)" }}>
                Hapus penghuni {tenant.nama}? Jika ada riwayat tagihan, penghapusan akan ditolak. Gunakan “Tandai keluar” untuk mempertahankan riwayat.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmDelete(false)} className="kosly-btn-outline">
                  Batal
                </button>
                <button type="button" onClick={handleDelete} disabled={saving} className="kosly-btn-primary disabled:opacity-50" style={{ backgroundColor: "var(--status-terlambat-text)" }}>
                  {saving ? "Menghapus..." : "Ya, Hapus Penghuni"}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
            {mode === "edit" && tenant ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
                className="kosly-btn-outline"
                style={{ color: "var(--status-terlambat-text)" }}
              >
                <TrashIcon className="w-4 h-4" />
                <span>Hapus Penghuni</span>
              </button>
            ) : <span />}
            <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline">
              Batal
            </button>
            <button
              type="submit"
              data-tour="save-tenant"
              disabled={
                saving ||
                isDataLoading ||
                (mode === "add" && emptyRooms.length === 0)
              }
              className="kosly-btn-primary disabled:opacity-50"
            >
              {mode === "add" ? "Simpan Penghuni" : "Simpan Perubahan"}
            </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function MoveOutModal({
  tenant,
  roomNumber,
  onConfirm,
  onClose,
}: {
  tenant: TenantRecord;
  roomNumber: string;
  onConfirm: (tglKeluar: string) => void;
  onClose: () => void;
}) {
  const [tglKeluar, setTglKeluar] = useState(() => new Date().toISOString().split("T")[0]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-out-title"
    >
      <div className="kosly-surface w-full sm:max-w-md rounded-t-[16px] sm:rounded-[12px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="move-out-title" className="text-[20px] font-bold">
              Tandai Penghuni Keluar
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              {tenant.nama} · Kamar {roomNumber}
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

        <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
          Penghuni yang ditandai keluar tidak lagi dibuatkan tagihan bulan berikutnya, sementara seluruh riwayat pembayaran tetap tersimpan.
        </p>

        <div>
          <label htmlFor="tgl-keluar" className="block text-[14px] font-semibold mb-1.5">
            Tanggal keluar
          </label>
          <input
            id="tgl-keluar"
            type="date"
            value={tglKeluar}
            onChange={(e) => setTglKeluar(e.target.value)}
            required
            className="kosly-input tabular-nums"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="kosly-btn-outline">
            Batal
          </button>
          <button
            type="button"
            onClick={() => onConfirm(tglKeluar)}
            className="kosly-btn-primary"
          >
            Konfirmasi Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
