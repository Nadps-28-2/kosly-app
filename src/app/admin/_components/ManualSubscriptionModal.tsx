"use client";

import React, { FormEvent, useEffect, useState } from "react";
import { formatDateID, formatRupiah } from "@/lib/format";
import { XIcon } from "@/components/Icons";

type ManualMethod = "manual" | "whatsapp" | "transfer";

interface AccountSummary {
  id: string;
  namaPemilik: string;
  email: string;
}

interface Activation {
  id: string;
  durationMonths: number;
  amount: string;
  method: ManualMethod;
  transferReference: string | null;
  reason: string;
  note: string | null;
  startsAt: string;
  previousEndsAt: string | null;
  endsAt: string;
  status: string;
  createdAt: string;
}

interface AuditLog {
  id: string;
  action: string;
  method: ManualMethod;
  amount: string;
  transferReference: string | null;
  reason: string;
  note: string | null;
  previousEndsAt: string | null;
  newEndsAt: string | null;
  createdAt: string;
  adminName: string | null;
  adminEmail: string | null;
}

interface ManualSubscriptionModalProps {
  account: AccountSummary;
  onClose: () => void;
  onUpdated: () => void;
}

const METHOD_LABELS: Record<ManualMethod, string> = {
  manual: "Manual",
  whatsapp: "WhatsApp",
  transfer: "Transfer",
};

function formatLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function ManualSubscriptionModal({
  account,
  onClose,
  onUpdated,
}: ManualSubscriptionModalProps) {
  const [current, setCurrent] = useState<any>(null);
  const [activations, setActivations] = useState<Activation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [prices, setPrices] = useState<Record<number, number>>({
    1: 79000,
    3: 210000,
    12: 750000,
  });
  const [durationMonths, setDurationMonths] = useState(1);
  const [amount, setAmount] = useState("79000");
  const [method, setMethod] = useState<ManualMethod>("transfer");
  const [transferReference, setTransferReference] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<{
    id: string;
    amount: string;
    method: ManualMethod;
    transferReference: string;
    reason: string;
    note: string;
    endsAt: string;
  } | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endpoint = `/api/admin/accounts/${account.id}/manual-subscriptions`;

  const fetchDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Gagal memuat data langganan.");
      }
      setCurrent(result.account);
      setActivations(result.activations || []);
      setAuditLogs(result.auditLogs || []);
      setPrices(result.packagePrices || prices);
      setAmount(String(result.packagePrices?.[durationMonths] ?? prices[durationMonths]));
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Gagal memuat data langganan.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDetails();
  }, [endpoint]);

  const send = async (methodName: "POST" | "PATCH" | "DELETE", body: object) => {
    const response = await fetch(endpoint, {
      method: methodName,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || "Perubahan langganan gagal disimpan.");
    }
    return result;
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await send("POST", {
        durationMonths,
        amount,
        method,
        transferReference,
        reason,
        note,
      });
      setReason("");
      setNote("");
      setTransferReference("");
      await fetchDetails();
      onUpdated();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Aktivasi gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await send("PATCH", {
        activationId: editing.id,
        amount: editing.amount,
        method: editing.method,
        transferReference: editing.transferReference,
        reason: editing.reason,
        note: editing.note,
        endsAt: new Date(editing.endsAt).toISOString(),
      });
      setEditing(null);
      await fetchDetails();
      onUpdated();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Koreksi aktivasi gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (activationId: string) => {
    if (!revokeReason.trim()) {
      setError("Alasan pembatalan wajib diisi.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await send("DELETE", { activationId, reason: revokeReason });
      setRevokingId(null);
      setRevokeReason("");
      await fetchDetails();
      onUpdated();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Pembatalan aktivasi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    "w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold">Kelola Langganan Manual</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {account.namaPemilik} · {account.email}
            </p>
            {current && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Status: <strong>{current.planStatus}</strong> · Berlaku hingga{" "}
                <strong>
                  {formatDateID(current.subscriptionEndsAt || current.trialEndsAt)}
                </strong>
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <XIcon className="h-5 w-5" />
          </button>
        </header>

        <div className="overflow-y-auto p-5">
          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Memuat detail langganan...</p>
          ) : (
            <>
              <form onSubmit={handleCreate} className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700 md:grid-cols-2">
                <h3 className="md:col-span-2 text-sm font-bold">Tambah / Perpanjang Paket</h3>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Durasi paket
                  <select
                    className={`${fieldClass} mt-1`}
                    value={durationMonths}
                    onChange={(event) => {
                      const duration = Number(event.target.value);
                      setDurationMonths(duration);
                      setAmount(String(prices[duration]));
                    }}
                  >
                    <option value={1}>1 bulan — {formatRupiah(prices[1])}</option>
                    <option value={3}>3 bulan — {formatRupiah(prices[3])}</option>
                    <option value={12}>1 tahun — {formatRupiah(prices[12])}</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Nominal (Rp)
                  <input className={`${fieldClass} mt-1`} type="number" min="0" max="100000000" step="1000" required value={amount} onChange={(event) => setAmount(event.target.value)} />
                </label>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Metode
                  <select className={`${fieldClass} mt-1`} value={method} onChange={(event) => setMethod(event.target.value as ManualMethod)}>
                    <option value="transfer">Transfer</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="manual">Manual lainnya</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Referensi transfer
                  <input className={`${fieldClass} mt-1`} maxLength={200} value={transferReference} onChange={(event) => setTransferReference(event.target.value)} placeholder="Nomor referensi / keterangan" />
                </label>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Alasan aktivasi
                  <input className={`${fieldClass} mt-1`} maxLength={1000} required value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contoh: pembayaran terkonfirmasi via WhatsApp" />
                </label>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Catatan
                  <input className={`${fieldClass} mt-1`} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan internal opsional" />
                </label>
                <div className="md:col-span-2 flex justify-end">
                  <button disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    {saving ? "Menyimpan..." : "Aktifkan / Perpanjang"}
                  </button>
                </div>
              </form>

              <section className="mt-6">
                <h3 className="mb-3 text-sm font-bold">Aktivasi Manual</h3>
                {activations.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800/60">Belum ada aktivasi manual.</p>
                ) : (
                  <div className="space-y-3">
                    {activations.map((activation) => (
                      <article key={activation.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="text-sm">
                            <p className="font-bold">
                              {activation.durationMonths === 12 ? "1 tahun" : `${activation.durationMonths} bulan`} · {formatRupiah(Number(activation.amount))}
                              <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] uppercase ${activation.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                                {activation.status === "active" ? "Aktif" : "Dibatalkan"}
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {METHOD_LABELS[activation.method]} · {formatDateID(activation.startsAt)} – {formatDateID(activation.endsAt)}
                            </p>
                            {activation.transferReference && <p className="mt-1 text-xs">Referensi: {activation.transferReference}</p>}
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{activation.reason}</p>
                            {activation.note && <p className="mt-1 text-xs text-slate-500">{activation.note}</p>}
                          </div>
                          {activation.status === "active" && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
                                onClick={() => {
                                  setEditing({
                                    id: activation.id,
                                    amount: String(activation.amount),
                                    method: activation.method,
                                    transferReference: activation.transferReference || "",
                                    reason: activation.reason,
                                    note: activation.note || "",
                                    endsAt: formatLocalDateTime(activation.endsAt),
                                  });
                                  setRevokingId(null);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                                onClick={() => {
                                  setRevokingId(activation.id);
                                  setRevokeReason("");
                                  setEditing(null);
                                }}
                              >
                                Batalkan
                              </button>
                            </div>
                          )}
                        </div>

                        {editing?.id === activation.id && (
                          <form onSubmit={handleEdit} className="mt-4 grid gap-3 border-t border-slate-200 pt-4 dark:border-slate-700 md:grid-cols-2">
                            <label className="text-xs font-semibold">
                              Nominal (Rp)
                              <input className={`${fieldClass} mt-1`} type="number" min="0" max="100000000" step="1000" required value={editing.amount} onChange={(event) => setEditing({ ...editing, amount: event.target.value })} />
                            </label>
                            <label className="text-xs font-semibold">
                              Metode
                              <select className={`${fieldClass} mt-1`} value={editing.method} onChange={(event) => setEditing({ ...editing, method: event.target.value as ManualMethod })}>
                                <option value="transfer">Transfer</option>
                                <option value="whatsapp">WhatsApp</option>
                                <option value="manual">Manual lainnya</option>
                              </select>
                            </label>
                            <label className="text-xs font-semibold">
                              Referensi transfer
                              <input className={`${fieldClass} mt-1`} maxLength={200} value={editing.transferReference} onChange={(event) => setEditing({ ...editing, transferReference: event.target.value })} />
                            </label>
                            <label className="text-xs font-semibold">
                              Masa berakhir
                              <input className={`${fieldClass} mt-1`} type="datetime-local" required value={editing.endsAt} onChange={(event) => setEditing({ ...editing, endsAt: event.target.value })} />
                            </label>
                            <label className="text-xs font-semibold">
                              Alasan perubahan
                              <input className={`${fieldClass} mt-1`} maxLength={1000} required value={editing.reason} onChange={(event) => setEditing({ ...editing, reason: event.target.value })} />
                            </label>
                            <label className="text-xs font-semibold">
                              Catatan
                              <input className={`${fieldClass} mt-1`} maxLength={2000} value={editing.note} onChange={(event) => setEditing({ ...editing, note: event.target.value })} />
                            </label>
                            <div className="md:col-span-2 flex justify-end gap-2">
                              <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" onClick={() => setEditing(null)}>Kembali</button>
                              <button disabled={saving} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Menyimpan..." : "Simpan koreksi"}</button>
                            </div>
                          </form>
                        )}

                        {revokingId === activation.id && (
                          <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-700 sm:flex-row">
                            <input className={fieldClass} maxLength={1000} required value={revokeReason} onChange={(event) => setRevokeReason(event.target.value)} placeholder="Alasan pembatalan wajib diisi" />
                            <button type="button" disabled={saving} onClick={() => void handleRevoke(activation.id)} className="shrink-0 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                              {saving ? "Memproses..." : "Konfirmasi batalkan"}
                            </button>
                            <button type="button" onClick={() => setRevokingId(null)} className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs">Kembali</button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="mt-6">
                <h3 className="mb-3 text-sm font-bold">Audit Perubahan (maks. 100)</h3>
                {auditLogs.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800/60">Belum ada catatan audit.</p>
                ) : (
                  <ol className="space-y-2">
                    {auditLogs.map((entry) => (
                      <li key={entry.id} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                        <div className="flex flex-wrap justify-between gap-2 font-semibold">
                          <span>{entry.action === "created" ? "Aktivasi dibuat" : entry.action === "edited" ? "Aktivasi dikoreksi" : "Aktivasi dibatalkan"}</span>
                          <span className="text-slate-500">{new Date(entry.createdAt).toLocaleString("id-ID")}</span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          Admin: {entry.adminName || entry.adminEmail || "Admin terhapus"} · {METHOD_LABELS[entry.method]} · {formatRupiah(Number(entry.amount))}
                          {entry.transferReference ? ` · Ref: ${entry.transferReference}` : ""}
                        </p>
                        <p className="mt-1">{entry.reason}{entry.note ? ` — ${entry.note}` : ""}</p>
                        {(entry.previousEndsAt || entry.newEndsAt) && (
                          <p className="mt-1 text-slate-500">
                            Masa berlaku: {formatDateID(entry.previousEndsAt)} → {formatDateID(entry.newEndsAt)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
