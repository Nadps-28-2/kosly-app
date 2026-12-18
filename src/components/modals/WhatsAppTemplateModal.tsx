"use client";

import React, { useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import { renderWhatsAppMessage } from "@/lib/format";
import { InvoiceView } from "@/types/kosly";
import { XIcon } from "@/components/Icons";

interface WhatsAppTemplateModalProps {
  open: boolean;
  sampleInvoice?: InvoiceView | null;
  onClose: () => void;
}

const TEMPLATE_VARIABLES = [
  "{nama}",
  "{kamar}",
  "{periode}",
  "{nominal}",
  "{jatuh_tempo}",
  "{denda}",
];

function WhatsAppTemplateForm({
  initialTemplate,
  sampleInvoice,
  onClose,
}: {
  initialTemplate: string;
  sampleInvoice?: InvoiceView | null;
  onClose: () => void;
}) {
  const { updateWhatsAppTemplate, isReadOnly } = useKosly();
  const [draft, setDraft] = useState(initialTemplate);

  const insertVariable = (variable: string) => {
    setDraft((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${variable}`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    updateWhatsAppTemplate(draft.trim() || initialTemplate);
    onClose();
  };

  const previewText = sampleInvoice
    ? renderWhatsAppMessage(draft, sampleInvoice)
    : draft;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-template-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="wa-template-title" className="text-[20px] font-bold leading-snug">
              Atur Template Pesan WhatsApp
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Satu format pesan yang dipakai saat Anda menagih penghuni lewat WhatsApp.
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

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <span className="block text-[13px] font-semibold mb-1.5" style={{ color: "var(--text-muted)" }}>
              Sisipkan data otomatis
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => insertVariable(v)}
                  className="kosly-btn-outline-sm text-[12px] min-h-[32px]"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="template-wa-input" className="block text-[14px] font-semibold mb-1.5">
              Format pesan penagihan
            </label>
            <textarea
              id="template-wa-input"
              rows={4}
              value={draft}
              disabled={isReadOnly}
              onChange={(e) => setDraft(e.target.value)}
              required
              className="kosly-input resize-y py-2.5 leading-relaxed"
            />
          </div>

          <div className="kosly-card p-3.5 space-y-1">
            <span className="text-[13px] font-semibold" style={{ color: "var(--text-muted)" }}>
              Contoh hasil pesan
            </span>
            <p className="text-[14px] leading-relaxed whitespace-pre-wrap">{previewText}</p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline w-full sm:w-auto">
              Batal
            </button>
            <button type="submit" disabled={isReadOnly} className="kosly-btn-primary w-full sm:w-auto">
              Simpan Template
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function WhatsAppTemplateModal({
  open,
  sampleInvoice,
  onClose,
}: WhatsAppTemplateModalProps) {
  const { property } = useKosly();
  if (!open) return null;
  return (
    <WhatsAppTemplateForm
      key={property.templateWa}
      initialTemplate={property.templateWa}
      sampleInvoice={sampleInvoice}
      onClose={onClose}
    />
  );
}
