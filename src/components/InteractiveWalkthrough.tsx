"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

export interface InteractiveWalkthroughStep {
  key: string;
  title: string;
  description: string;
  targetKeys: string[];
  isSummary?: boolean;
  secondaryActionLabel?: string;
}

interface InteractiveWalkthroughProps {
  open: boolean;
  step: InteractiveWalkthroughStep;
  stepNumber: number;
  totalSteps: number;
  refreshKey: string;
  onTargetAction: (targetKey: string) => void;
  onSecondaryAction: () => void;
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
  onSecondaryAction,
  onSkip,
  onComplete,
}: InteractiveWalkthroughProps) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [mobileKeyboardInset, setMobileKeyboardInset] = useState(0);
  const [modalAware, setModalAware] = useState(false);
  const [modalDockBottom, setModalDockBottom] = useState(8);
  const desktopCardRef = useRef<HTMLDivElement>(null);
  const mobileCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !window.visualViewport) return;

    const viewport = window.visualViewport;
    const updateKeyboardInset = () => {
      const inset = window.matchMedia("(max-width: 767px)").matches
        ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      setMobileKeyboardInset((current) =>
        Math.abs(current - inset) < 1 ? current : inset
      );
    };

    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    window.addEventListener("resize", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      window.removeEventListener("resize", updateKeyboardInset);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const snapshots = new Map<
      HTMLElement,
      {
        pointerEvents: string;
        position: string;
        zIndex: string;
        outline: string;
        outlineOffset: string;
        paddingBottom: string;
      }
    >();
    let activeTarget: HTMLElement | null = null;
    let activeDialog: HTMLElement | null = null;

    const snapshot = (element: HTMLElement) => {
      if (!snapshots.has(element)) {
        snapshots.set(element, {
          pointerEvents: element.style.pointerEvents,
          position: element.style.position,
          zIndex: element.style.zIndex,
          outline: element.style.outline,
          outlineOffset: element.style.outlineOffset,
          paddingBottom: element.style.paddingBottom,
        });
      }
    };

    const findTarget = () => {
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      for (const key of step.targetKeys) {
        const candidate = Array.from(
          document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)
        ).find((element) => {
          if (!isVisible(element)) return false;
          if (!isMobile || step.key !== "navigate-settings") return true;
          const settingsDrawer = element.closest<HTMLElement>(
            '[data-tour-scope="settings-drawer"]'
          );
          if (settingsDrawer) return isVisible(settingsDrawer);
          const rect = element.getBoundingClientRect();
          const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.bottom > 0 &&
            rect.right > 0 &&
            rect.top < viewportHeight &&
            rect.left < window.innerWidth
          );
        });
        if (candidate) return candidate;
      }
      return null;
    };

    const findActiveDialog = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"][aria-modal="true"]:not([data-tour-ui])'
        )
      ).find(isVisible) ?? null;

    const allowInteraction = (root: HTMLElement | null) => {
      if (!root) return;
      const elements = [root, ...root.querySelectorAll<HTMLElement>("*")];
      for (const element of elements) {
        snapshot(element);
        element.style.pointerEvents = "auto";
      }
    };

    const applyBlocking = () => {
      activeDialog = findActiveDialog();
      setModalAware((previous) =>
        previous !== Boolean(activeDialog) ? Boolean(activeDialog) : previous
      );
      if (activeDialog && window.matchMedia("(max-width: 767px)").matches) {
        const dialogSurface = activeDialog.firstElementChild as HTMLElement | null;
        const surfaceTop =
          dialogSurface?.getBoundingClientRect().top ??
          activeDialog.getBoundingClientRect().top;
        const minBottom = mobileKeyboardInset + 8;
        const maxBottom = Math.max(minBottom, window.innerHeight - 64);
        const nextBottom = Math.min(
          maxBottom,
          Math.max(minBottom, window.innerHeight - surfaceTop + 8)
        );
        setModalDockBottom((previous) =>
          Math.abs(previous - nextBottom) < 1 ? previous : nextBottom
        );
      } else {
        setModalDockBottom(8);
      }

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
        element.style.pointerEvents = activeDialog
          ? element.matches("[data-tour-dismiss]")
            ? "auto"
            : "none"
          : "auto";
      }

      const nextTarget = findTarget();
      const nextScope = nextTarget?.closest<HTMLElement>("[data-tour-scope]") ?? null;
      allowInteraction(activeDialog);
      allowInteraction(nextScope);
      allowInteraction(nextTarget);

      if (nextScope) {
        snapshot(nextScope);
        nextScope.style.zIndex = "90";
        if (window.matchMedia("(max-width: 767px)").matches && nextTarget) {
          let scrollContainer = nextTarget.parentElement;
          while (scrollContainer && scrollContainer !== nextScope) {
            const overflowY = window.getComputedStyle(scrollContainer).overflowY;
            if (overflowY === "auto" || overflowY === "scroll") {
              snapshot(scrollContainer);
              scrollContainer.style.paddingBottom =
                "calc(6rem + env(safe-area-inset-bottom))";
              break;
            }
            scrollContainer = scrollContainer.parentElement;
          }
        }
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
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal", "class", "role"],
    });
    const visualViewport = window.visualViewport;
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
    visualViewport?.addEventListener("resize", applyBlocking);

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateSpotlight);
      window.removeEventListener("resize", applyBlocking);
      visualViewport?.removeEventListener("resize", applyBlocking);
      for (const [element, previous] of snapshots) {
        element.style.pointerEvents = previous.pointerEvents;
        element.style.position = previous.position;
        element.style.zIndex = previous.zIndex;
        element.style.outline = previous.outline;
        element.style.outlineOffset = previous.outlineOffset;
        element.style.paddingBottom = previous.paddingBottom;
      }
    };
  }, [mobileKeyboardInset, open, refreshKey, step.key, step.targetKeys]);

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
      const scope = targetElement.closest<HTMLElement>("[data-tour-scope]");
      if (scope) {
        const mobileField = isMobile()
          ? scope.querySelector<HTMLElement>("input:focus, select:focus, textarea:focus") ??
            scope.querySelector<HTMLElement>(
              'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
            )
          : null;
        (mobileField ?? targetElement).scrollIntoView({
          block: "center",
          behavior: "smooth",
        });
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
    const visualViewport = window.visualViewport;
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);
    visualViewport?.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      visualViewport?.removeEventListener("resize", handleResize);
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
      if (modalAware) return;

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
  }, [modalAware, onSkip, open, target]);

  const targetReady = step.isSummary || Boolean(target);
  const positionMatchesTarget = target !== null && position?.target === target;
  const targetInMobileNavigation = Boolean(
    target?.closest('nav[aria-label="Navigasi seluler"]')
  );
  const clearMobileBottomNavigation =
    targetInMobileNavigation || Boolean(step.secondaryActionLabel);
  const compactMobileCard =
    !step.isSummary &&
    (Boolean(target?.closest("[data-tour-scope]")) ||
      targetInMobileNavigation ||
      Boolean(step.secondaryActionLabel));
  const mobileDescription = targetReady
    ? step.description
    : "Target panduan sedang dimuat. Anda dapat melewati panduan dengan aman.";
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
  const renderModalDock = (titleId: string) => (
    <div className="flex h-[48px] min-w-0 items-center gap-2">
      <p
        id={titleId}
        className="line-clamp-1 min-w-0 flex-1 text-[11px] leading-snug text-[var(--text-primary)]"
      >
        {step.description}
      </p>
      <button
        type="button"
        data-tour-dismiss
        onClick={onSkip}
        className="inline-flex min-h-[32px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
        style={{ pointerEvents: "auto" }}
      >
        Lewati panduan
      </button>
    </div>
  );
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
      {step.secondaryActionLabel && (
        <button
          type="button"
          onClick={onSecondaryAction}
          className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[var(--brand-secondary)] px-4 text-xs font-bold text-white"
        >
          {step.secondaryActionLabel}
        </button>
      )}
      <button
        type="button"
        onClick={onSkip}
        className="mt-2 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[var(--border-color)] px-4 text-xs font-semibold text-[var(--text-primary)]"
      >
        Lewati panduan
      </button>
    </>
  );

  if (!open) return null;

  return (
    <>
      {!modalAware && backdropPanels.map((panel, index) => (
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
        aria-modal={!modalAware}
        aria-labelledby="interactive-tour-title-desktop"
        className={`fixed z-[100] hidden w-[min(360px,calc(100vw-24px))] rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] shadow-2xl md:block ${
          modalAware
            ? "right-4 bottom-4 max-h-[76px] overflow-hidden px-3 py-2"
            : `max-h-[calc(100dvh-100px)] overflow-y-auto p-4 ${
                step.isSummary ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : ""
              }`
        }`}
        style={
          modalAware
            ? { pointerEvents: "none" }
            : step.isSummary
            ? undefined
            : {
                top: positionMatchesTarget ? position.top : 12,
                left: positionMatchesTarget ? position.left : 12,
                visibility: positionMatchesTarget || !target ? "visible" : "hidden",
              }
        }
      >
        {modalAware
          ? renderModalDock("interactive-tour-title-desktop")
          : renderCard("interactive-tour-title-desktop")}
      </div>
      <div
        ref={mobileCardRef}
        data-tour-ui
        role="dialog"
        aria-modal={!modalAware}
        aria-labelledby="interactive-tour-title-mobile"
        className={`fixed inset-x-3 z-[100] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-page)] shadow-2xl md:hidden ${
          modalAware
            ? "max-h-[76px] overflow-hidden px-3 py-2"
            : `overflow-y-auto ${
                compactMobileCard ? "p-3" : "max-h-[min(42dvh,320px)] p-4"
              } ${step.isSummary ? "top-1/2 -translate-y-1/2" : ""}`
        }`}
        style={{
          bottom: modalAware
            ? `calc(${modalDockBottom}px + env(safe-area-inset-bottom))`
            : step.isSummary
              ? undefined
              : `calc(${mobileKeyboardInset}px + env(safe-area-inset-bottom) + ${
                  clearMobileBottomNavigation ? "80px" : "8px"
                })`,
          ...(modalAware ? { pointerEvents: "none" as const } : {}),
        }}
      >
        {modalAware ? (
          renderModalDock("interactive-tour-title-mobile")
        ) : compactMobileCard ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[var(--brand-secondary)]">
                {stepNumber}/{totalSteps}
              </span>
              <h2
                id="interactive-tour-title-mobile"
                className="line-clamp-1 min-w-0 text-[13px] font-bold text-[var(--text-primary)]"
              >
                {step.title}
              </h2>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <p className="line-clamp-1 min-w-0 flex-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                {mobileDescription}
              </p>
              {step.secondaryActionLabel && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="inline-flex min-h-[32px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[var(--brand-secondary)] px-2.5 text-[11px] font-bold text-white"
                >
                  {step.secondaryActionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex min-h-[32px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[var(--border-color)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
              >
                Lewati
              </button>
            </div>
          </>
        ) : (
          renderCard("interactive-tour-title-mobile")
        )}
      </div>
    </>
  );
}
