"use client";

import React, { useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import {
  buildWhatsAppUrl,
  formatPeriodLabel,
  formatRupiah,
  renderWhatsAppMessage,
} from "@/lib/format";
import { InvoiceView } from "@/types/kosly";
import { CopyIcon, ExternalLinkIcon, WhatsAppIcon, XIcon } from "@/components/Icons";

interface WhatsAppModalProps {
  invoice: InvoiceView | null;
  onClose: () => void;
}

function WhatsAppModalForm({
  invoice,
  templateWa,
  onClose,
}: {
  invoice: InvoiceView;
  templateWa: string;
  onClose: () => void;
}) {
  const { showToast } = useKosly();
  const [message, setMessage] = useState(() =>
    renderWhatsAppMessage(templateWa, invoice)
  );
  const [copied, setCopied] = useState(false);

  const waUrl = buildWhatsAppUrl(invoice.noWa, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      showToast({
        title: `Pesan untuk ${invoice.namaPenghuni} tersalin`,
        detail: "Siap ditempel ke WhatsApp Anda.",
        tone: "success",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="wa-modal-title" className="text-[20px] font-bold leading-snug">
              Tagih via WhatsApp
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              {invoice.namaPenghuni} · Kamar {invoice.nomorKamar} ({invoice.noWa})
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

        <div className="mt-4 space-y-4">
          <div className="kosly-card p-3 flex items-center justify-between gap-3">
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Tagihan {formatPeriodLabel(invoice.periode)}
            </span>
            <span className="text-[16px] font-bold tabular-nums">
              {formatRupiah(invoice.totalTagihan)}
            </span>
          </div>

          <div>
            <label htmlFor="wa-message-text" className="block text-[14px] font-semibold mb-1.5">
              Isi pesan WhatsApp
            </label>
            <textarea
              id="wa-message-text"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="kosly-input resize-y py-2.5 leading-relaxed"
            />
            <p className="text-[13px] mt-1.5" style={{ color: "var(--text-muted)" }}>
              Pesan dikirim dari WhatsApp Anda sebagai pemilik kos, tanpa mencantumkan nama Kosly.
            </p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
            <button type="button" onClick={handleCopy} className="kosly-btn-outline w-full sm:w-auto">
              <CopyIcon className="w-4 h-4" />
              <span>{copied ? "Pesan Tersalin" : "Salin Pesan"}</span>
            </button>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button type="button" onClick={onClose} className="kosly-btn-outline w-full sm:w-auto">
                Tutup
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="kosly-btn-primary w-full sm:w-auto no-underline"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>Buka WhatsApp</span>
                <ExternalLinkIcon className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppModal({ invoice, onClose }: WhatsAppModalProps) {
  const { property } = useKosly();
  if (!invoice) return null;
  return (
    <WhatsAppModalForm
      key={`${invoice.id}-${property.templateWa}`}
      invoice={invoice}
      templateWa={property.templateWa}
      onClose={onClose}
    />
  );
}
