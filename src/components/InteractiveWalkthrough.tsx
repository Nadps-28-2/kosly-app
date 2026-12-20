"use client";

import { useEffect, useRef, useState } from "react";

export interface InteractiveWalkthroughStep {
  key: string;
  title: string;
  description: string;
}

interface InteractiveWalkthroughProps {
  open: boolean;
  steps: InteractiveWalkthroughStep[];
  startIndex: number;
  onClose: () => void;
}

interface TooltipPosition {
  stepKey: string;
  top: number;
  left: number;
}

export function InteractiveWalkthrough({
  open,
  steps,
  startIndex,
  onClose,
}: InteractiveWalkthroughProps) {
  const [stepIndex, setStepIndex] = useState(() =>
    Math.min(Math.max(startIndex, 0), Math.max(steps.length - 1, 0))
  );
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const desktopTooltipRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const step = steps[stepIndex];
  const stepKey = step?.key;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !stepKey) return;

    const target = document.querySelector<HTMLElement>(
      `[data-walkthrough-target="${stepKey}"]`
    );
    if (!target) return;

    const previousOutline = target.style.outline;
    const previousOutlineOffset = target.style.outlineOffset;
    target.style.outline = "3px solid var(--brand-secondary)";
    target.style.outlineOffset = "3px";

    const isMobile = () => window.matchMedia("(max-width: 767px)").matches;
    const getSafeTop = () => {
      const header = document.querySelector<HTMLElement>("header.sticky");
      return Math.max(16, (header?.getBoundingClientRect().bottom ?? 0) + 12);
    };

    const scrollTargetIntoView = () => {
      const rect = target.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const safeTop = getSafeTop();
      const safeBottom = isMobile()
        ? (mobileSheetRef.current?.getBoundingClientRect().top ?? viewportHeight * 0.6) - 16
        : viewportHeight - 16;
      const availableHeight = safeBottom - safeTop;
      let scrollDelta = 0;

      if (rect.height > availableHeight) {
        scrollDelta = rect.top - safeTop;
      } else if (rect.top < safeTop) {
        scrollDelta = rect.top - safeTop;
      } else if (rect.bottom > safeBottom) {
        scrollDelta = rect.bottom - safeBottom;
      }

      if (scrollDelta) {
        window.scrollTo({
          top: Math.max(0, window.scrollY + scrollDelta),
          behavior: "smooth",
        });
      }
    };

    const positionDesktopTooltip = () => {
      if (isMobile()) {
        setPosition(null);
        return;
      }

      const tooltip = desktopTooltipRef.current;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const targetRect = target.getBoundingClientRect();
      const width = tooltip?.offsetWidth || Math.min(320, viewportWidth - 32);
      const height = tooltip?.offsetHeight || 240;
      const safeTop = getSafeTop();
      const gap = 12;
      const margin = 12;
      const spaces = {
        bottom: viewportHeight - targetRect.bottom - gap - margin,
        top: targetRect.top - gap - safeTop,
        right: viewportWidth - targetRect.right - gap - margin,
        left: targetRect.left - gap - margin,
      };

      let placement: "bottom" | "top" | "right" | "left";
      if (spaces.bottom >= height) placement = "bottom";
      else if (spaces.top >= height) placement = "top";
      else if (spaces.right >= width) placement = "right";
      else if (spaces.left >= width) placement = "left";
      else {
        placement = (Object.entries(spaces).sort((a, b) => b[1] - a[1])[0][0] as typeof placement);
      }

      let left = targetRect.left + (targetRect.width - width) / 2;
      let top = targetRect.bottom + gap;
      if (placement === "top") top = targetRect.top - height - gap;
      if (placement === "right") {
        left = targetRect.right + gap;
        top = targetRect.top + (targetRect.height - height) / 2;
      }
      if (placement === "left") {
        left = targetRect.left - width - gap;
        top = targetRect.top + (targetRect.height - height) / 2;
      }

      const maxLeft = Math.max(margin, viewportWidth - width - margin);
      const maxTop = Math.max(safeTop, viewportHeight - height - margin);
      const next = {
        stepKey,
        left: Math.min(maxLeft, Math.max(margin, left)),
        top: Math.min(maxTop, Math.max(safeTop, top)),
      };
      setPosition((previous) =>
        previous &&
        Math.abs(previous.left - next.left) < 1 &&
        Math.abs(previous.top - next.top) < 1
          ? previous
          : next
      );
    };

    const frame = window.requestAnimationFrame(() => {
      scrollTargetIntoView();
      positionDesktopTooltip();
    });
    const handleScroll = () => positionDesktopTooltip();
    const handleResize = () => {
      scrollTargetIntoView();
      positionDesktopTooltip();
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      target.style.outline = previousOutline;
      target.style.outlineOffset = previousOutlineOffset;
    };
  }, [open, stepKey]);

  if (!open || !step) return null;
  const positionMatchesStep = position?.stepKey === step.key;

  const goBack = () => setStepIndex((current) => Math.max(0, current - 1));
  const goForward = () => {
    if (stepIndex >= steps.length - 1) onClose();
    else setStepIndex((current) => current + 1);
  };

  const renderPanel = (titleId: string) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--brand-secondary)]">
            Langkah {stepIndex + 1} dari {steps.length}
          </p>
          <h2 id={titleId} className="mt-1 line-clamp-2 text-sm font-bold text-[var(--text-primary)]">
            {step.title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panduan"
          className="inline-flex min-h-[40px] shrink-0 items-center rounded-lg px-2 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
        >
          Tutup
        </button>
      </div>
      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-muted)]">
        {step.description}
      </p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goBack}
          disabled={stepIndex === 0}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[var(--border-color)] px-3 text-xs font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Kembali
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg px-3 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
        >
          Lewati
        </button>
        <button
          type="button"
          onClick={goForward}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[var(--brand-secondary)] px-4 text-xs font-bold text-white"
        >
          {stepIndex === steps.length - 1 ? "Selesai" : "Lanjut"}
        </button>
      </div>
    </>
  );

  return (
    <>
      <div
        ref={desktopTooltipRef}
        role="dialog"
        aria-labelledby="walkthrough-title-desktop"
        className="fixed z-[70] hidden max-h-[calc(100dvh-100px)] overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] p-4 shadow-2xl md:block"
        style={{
          top: positionMatchesStep ? position.top : 12,
          left: positionMatchesStep ? position.left : 12,
          width: "min(320px, calc(100vw - 24px))",
          visibility: positionMatchesStep ? "visible" : "hidden",
        }}
      >
        {renderPanel("walkthrough-title-desktop")}
      </div>
      <div
        ref={mobileSheetRef}
        role="dialog"
        aria-labelledby="walkthrough-title-mobile"
        className="fixed inset-x-3 z-[70] max-h-[min(54dvh,420px)] overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-page)] p-4 shadow-2xl md:hidden"
        style={{
          bottom: "calc(76px + env(safe-area-inset-bottom))",
        }}
      >
        {renderPanel("walkthrough-title-mobile")}
      </div>
    </>
  );
}
