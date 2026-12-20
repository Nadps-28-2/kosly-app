"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

export interface InteractiveWalkthroughStep {
  key: string;
  title: string;
  description: string;
  targetKeys: string[];
  isSummary?: boolean;
}

interface InteractiveWalkthroughProps {
  open: boolean;
  step: InteractiveWalkthroughStep;
  stepNumber: number;
  totalSteps: number;
  refreshKey: string;
  onTargetAction: (targetKey: string) => void;
  onSkip: () => void;
  onComplete: () => void;
}

interface TooltipPosition {
  target: HTMLElement;
  top: number;
  left: number;
}

interface SpotlightRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  viewportWidth: number;
  viewportHeight: number;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isVisible(element: HTMLElement) {
  return (
    element.getClientRects().length > 0 &&
    window.getComputedStyle(element).visibility !== "hidden"
  );
}

export function InteractiveWalkthrough({
  open,
  step,
  stepNumber,
  totalSteps,
  refreshKey,
  onTargetAction,
  onSkip,
  onComplete,
}: InteractiveWalkthroughProps) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const desktopCardRef = useRef<HTMLDivElement>(null);
  const mobileCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const snapshots = new Map<
      HTMLElement,
      { pointerEvents: string; position: string; zIndex: string; outline: string; outlineOffset: string }
    >();
    let activeTarget: HTMLElement | null = null;

    const snapshot = (element: HTMLElement) => {
      if (!snapshots.has(element)) {
        snapshots.set(element, {
          pointerEvents: element.style.pointerEvents,
          position: element.style.position,
          zIndex: element.style.zIndex,
          outline: element.style.outline,
          outlineOffset: element.style.outlineOffset,
        });
      }
    };

    const findTarget = () => {
      for (const key of step.targetKeys) {
        const candidate = Array.from(
          document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)
        ).find(isVisible);
        if (candidate) return candidate;
      }
      return null;
    };

    const allowInteraction = (root: HTMLElement | null) => {
      if (!root) return;
      const elements = [root, ...root.querySelectorAll<HTMLElement>("*")];
      for (const element of elements) {
        snapshot(element);
        element.style.pointerEvents = "auto";
      }
    };

    const applyBlocking = () => {
      const pageElements = document.body.querySelectorAll<HTMLElement>("*");
      for (const element of pageElements) {
        if (element.closest("[data-tour-ui]")) continue;
        snapshot(element);
        element.style.pointerEvents = "none";
      }
      const tourElements = document.querySelectorAll<HTMLElement>(
        "[data-tour-ui], [data-tour-ui] *"
      );
      for (const element of tourElements) {
        snapshot(element);
        element.style.pointerEvents = "auto";
      }

      const nextTarget = findTarget();
      const nextScope = nextTarget?.closest<HTMLElement>("[data-tour-scope]") ?? null;
      allowInteraction(nextScope);
      allowInteraction(nextTarget);

      if (nextScope) {
        snapshot(nextScope);
        nextScope.style.zIndex = "90";
      }
      if (nextTarget) {
        snapshot(nextTarget);
        nextTarget.style.outline = "3px solid var(--brand-secondary)";
        nextTarget.style.outlineOffset = "3px";
        const rect = nextTarget.getBoundingClientRect();
        const nextSpotlight = {
          top: Math.max(0, rect.top - 5),
          left: Math.max(0, rect.left - 5),
          right: Math.min(window.innerWidth, rect.right + 5),
          bottom: Math.min(window.innerHeight, rect.bottom + 5),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        };
        setSpotlightRect((previous) =>
          previous &&
          Math.abs(previous.top - nextSpotlight.top) < 1 &&
          Math.abs(previous.left - nextSpotlight.left) < 1 &&
          Math.abs(previous.right - nextSpotlight.right) < 1 &&
          Math.abs(previous.bottom - nextSpotlight.bottom) < 1
            ? previous
            : nextSpotlight
        );
      } else {
        setSpotlightRect(null);
      }

      if (activeTarget && activeTarget !== nextTarget) {
        const previous = snapshots.get(activeTarget);
        if (previous) {
          activeTarget.style.outline = previous.outline;
          activeTarget.style.outlineOffset = previous.outlineOffset;
        }
      }
      activeTarget = nextTarget;
      setTarget((previous) => (previous === nextTarget ? previous : nextTarget));
    };

    applyBlocking();
    const observer = new MutationObserver(applyBlocking);
    observer.observe(document.body, { childList: true, subtree: true });
    const updateSpotlight = () => {
      if (!activeTarget || !document.body.contains(activeTarget)) return;
      const rect = activeTarget.getBoundingClientRect();
      const nextSpotlight = {
        top: Math.max(0, rect.top - 5),
        left: Math.max(0, rect.left - 5),
        right: Math.min(window.innerWidth, rect.right + 5),
        bottom: Math.min(window.innerHeight, rect.bottom + 5),
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
      setSpotlightRect((previous) =>
        previous &&
        Math.abs(previous.top - nextSpotlight.top) < 1 &&
        Math.abs(previous.left - nextSpotlight.left) < 1 &&
        Math.abs(previous.right - nextSpotlight.right) < 1 &&
        Math.abs(previous.bottom - nextSpotlight.bottom) < 1
          ? previous
          : nextSpotlight
      );
    };
    window.addEventListener("scroll", updateSpotlight, { passive: true });
    window.addEventListener("resize", applyBlocking);

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateSpotlight);
      window.removeEventListener("resize", applyBlocking);
      for (const [element, previous] of snapshots) {
        element.style.pointerEvents = previous.pointerEvents;
        element.style.position = previous.position;
        element.style.zIndex = previous.zIndex;
        element.style.outline = previous.outline;
        element.style.outlineOffset = previous.outlineOffset;
      }
    };
  }, [open, refreshKey, step.key, step.targetKeys]);

  useEffect(() => {
    if (!open || !target) return;
    const handleClick = () => {
      const targetKey = target.dataset.tour;
      if (targetKey) onTargetAction(targetKey);
    };
    target.addEventListener("click", handleClick);
    return () => target.removeEventListener("click", handleClick);
  }, [onTargetAction, open, target]);

  useEffect(() => {
    if (!open || step.isSummary) return;

    const targetElement = target;
    if (!targetElement) return;

    const isMobile = () => window.matchMedia("(max-width: 767px)").matches;
    const safeTop = () => {
      const header = document.querySelector<HTMLElement>("header.sticky");
      return Math.max(16, (header?.getBoundingClientRect().bottom ?? 0) + 12);
    };

    const scrollTargetIntoView = () => {
      if (targetElement.closest("[data-tour-scope]")) {
        targetElement.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      const fixedNavigation = targetElement.closest<HTMLElement>("nav, aside");
      if (
        fixedNavigation &&
        ["fixed", "sticky"].includes(window.getComputedStyle(fixedNavigation).position)
      ) {
        return;
      }
      const rect = targetElement.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const safeBottom = isMobile()
        ? (mobileCardRef.current?.getBoundingClientRect().top ?? viewportHeight * 0.6) - 16
        : viewportHeight - 16;
      let scrollDelta = 0;
      if (rect.top < safeTop()) scrollDelta = rect.top - safeTop();
      else if (rect.bottom > safeBottom) scrollDelta = rect.bottom - safeBottom;
      if (scrollDelta) {
        window.scrollTo({
          top: Math.max(0, window.scrollY + scrollDelta),
          behavior: "smooth",
        });
      }
    };

    const positionDesktopCard = () => {
      if (isMobile()) return;
      const card = desktopCardRef.current;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const rect = targetElement.getBoundingClientRect();
      const width = card?.offsetWidth || Math.min(320, viewportWidth - 24);
      const height = card?.offsetHeight || 240;
      const margin = 12;
      const gap = 14;
      const topLimit = safeTop();
      const spaces = {
        bottom: viewportHeight - rect.bottom - gap - margin,
        top: rect.top - gap - topLimit,
        right: viewportWidth - rect.right - gap - margin,
        left: rect.left - gap - margin,
      };

      let placement: keyof typeof spaces = "bottom";
      if (spaces.bottom < height) {
        if (spaces.top >= height) placement = "top";
        else if (spaces.right >= width) placement = "right";
        else if (spaces.left >= width) placement = "left";
        else {
          placement = Object.entries(spaces).sort((a, b) => b[1] - a[1])[0][0] as keyof typeof spaces;
        }
      }

      let left = rect.left + (rect.width - width) / 2;
      let top = rect.bottom + gap;
      if (placement === "top") top = rect.top - height - gap;
      if (placement === "right") {
        left = rect.right + gap;
        top = rect.top + (rect.height - height) / 2;
      }
      if (placement === "left") {
        left = rect.left - width - gap;
        top = rect.top + (rect.height - height) / 2;
      }

      const maxLeft = Math.max(margin, viewportWidth - width - margin);
      const maxTop = Math.max(topLimit, viewportHeight - height - margin);
      const next = {
        target: targetElement,
        left: Math.min(maxLeft, Math.max(margin, left)),
        top: Math.min(maxTop, Math.max(topLimit, top)),
      };
      setPosition((previous) =>
        previous?.target === targetElement &&
        Math.abs(previous.left - next.left) < 1 &&
        Math.abs(previous.top - next.top) < 1
          ? previous
          : next
      );
    };

    const frame = window.requestAnimationFrame(() => {
      scrollTargetIntoView();
      positionDesktopCard();
      const scope = targetElement.closest<HTMLElement>("[data-tour-scope]");
      const firstField = scope?.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
      );
      (firstField ?? targetElement).focus({ preventScroll: true });
    });
    const handleScroll = () => positionDesktopCard();
    const handleResize = () => {
      scrollTargetIntoView();
      positionDesktopCard();
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, step.isSummary, target]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onSkip();
        return;
      }
      if (event.key !== "Tab") return;

      const scope = target?.closest<HTMLElement>("[data-tour-scope]");
      const scopeFocusable = scope
        ? Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible)
        : target && isVisible(target)
          ? [target]
          : [];
      const panelFocusable = Array.from(
        document.querySelectorAll<HTMLElement>("[data-tour-ui] button:not([disabled])")
      ).filter(isVisible);
      const focusable = [...new Set([...scopeFocusable, ...panelFocusable])];
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && currentIndex <= 0) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (!event.shiftKey && (currentIndex === -1 || currentIndex === focusable.length - 1)) {
        event.preventDefault();
        focusable[0].focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onSkip, open, target]);

  const targetReady = step.isSummary || Boolean(target);
  const positionMatchesTarget = target !== null && position?.target === target;
  const backdropStyle = (style: CSSProperties) => ({
    ...style,
    pointerEvents: "auto" as const,
  });
  const backdropPanels = spotlightRect
    ? [
        {
          top: 0,
          left: 0,
          width: spotlightRect.viewportWidth,
          height: spotlightRect.top,
        },
        {
          top: spotlightRect.top,
          left: 0,
          width: spotlightRect.left,
          height: spotlightRect.bottom - spotlightRect.top,
        },
        {
          top: spotlightRect.top,
          left: spotlightRect.right,
          width: spotlightRect.viewportWidth - spotlightRect.right,
          height: spotlightRect.bottom - spotlightRect.top,
        },
        {
          top: spotlightRect.bottom,
          left: 0,
          width: spotlightRect.viewportWidth,
          height: spotlightRect.viewportHeight - spotlightRect.bottom,
        },
      ]
    : [{ top: 0, left: 0, width: "100vw", height: "100dvh" }];
  const renderCard = (titleId: string) => (
    <>
      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--brand-secondary)]">
        Langkah {stepNumber} dari {totalSteps}
      </p>
      <h2 id={titleId} className="mt-1 line-clamp-2 text-sm font-bold text-[var(--text-primary)]">
        {step.title}
      </h2>
      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-muted)]">
        {targetReady
          ? step.description
          : "Target panduan sedang dimuat. Jika tidak muncul, Anda dapat melewati panduan dengan aman."}
      </p>
      {step.isSummary && (
        <button
          type="button"
          onClick={onComplete}
          className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[var(--brand-secondary)] px-4 text-xs font-bold text-white"
        >
          Selesai
        </button>
      )}
      <button
        type="button"
        onClick={onSkip}
        className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[var(--border-color)] px-4 text-xs font-semibold text-[var(--text-primary)]"
      >
        Lewati panduan
      </button>
    </>
  );

  if (!open) return null;

  return (
    <>
      {backdropPanels.map((panel, index) => (
        <div
          key={index}
          data-tour-ui
          aria-hidden="true"
          className="fixed z-[80] bg-black/75"
          style={backdropStyle(panel)}
        />
      ))}
      <div
        ref={desktopCardRef}
        data-tour-ui
        role="dialog"
        aria-modal="true"
        aria-labelledby="interactive-tour-title-desktop"
        className={`fixed z-[100] hidden max-h-[calc(100dvh-100px)] w-[min(320px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] p-4 shadow-2xl md:block ${
          step.isSummary ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : ""
        }`}
        style={
          step.isSummary
            ? undefined
            : {
                top: positionMatchesTarget ? position.top : 12,
                left: positionMatchesTarget ? position.left : 12,
                visibility: positionMatchesTarget || !target ? "visible" : "hidden",
              }
        }
      >
        {renderCard("interactive-tour-title-desktop")}
      </div>
      <div
        ref={mobileCardRef}
        data-tour-ui
        role="dialog"
        aria-modal="true"
        aria-labelledby="interactive-tour-title-mobile"
        className={`fixed inset-x-3 z-[100] max-h-[min(42dvh,320px)] overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-page)] p-4 shadow-2xl md:hidden ${
          step.isSummary ? "top-1/2 -translate-y-1/2" : ""
        }`}
        style={{
          bottom: step.isSummary ? undefined : "calc(76px + env(safe-area-inset-bottom))",
        }}
      >
        {renderCard("interactive-tour-title-mobile")}
      </div>
    </>
  );
}
