"use client";

import Image from "next/image";
import React, { useRef } from "react";

type AuthEmeraldCanvasProps = {
  variant: "login" | "register";
};

export function AuthEmeraldCanvas({ variant }: AuthEmeraldCanvasProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<number | null>(null);
  const isLogin = variant === "login";
  const defaultSpot = isLogin ? { x: 72, y: 58 } : { x: 28, y: 62 };

  const setAmbientTarget = (x: number, y: number, parallaxX: number, parallaxY: number) => {
    const section = sectionRef.current;
    if (!section) return;

    section.dataset.targetSpotX = String(x);
    section.dataset.targetSpotY = String(y);
    section.dataset.targetParallaxX = String(parallaxX);
    section.dataset.targetParallaxY = String(parallaxY);

    if (frameRef.current !== null) return;

    const animate = () => {
      const current = sectionRef.current;
      if (!current) {
        frameRef.current = null;
        return;
      }

      const spotX = Number(current.dataset.spotX ?? defaultSpot.x);
      const spotY = Number(current.dataset.spotY ?? defaultSpot.y);
      const parallaxX = Number(current.dataset.parallaxX ?? 0);
      const parallaxY = Number(current.dataset.parallaxY ?? 0);
      const targetSpotX = Number(current.dataset.targetSpotX ?? defaultSpot.x);
      const targetSpotY = Number(current.dataset.targetSpotY ?? defaultSpot.y);
      const targetParallaxX = Number(current.dataset.targetParallaxX ?? 0);
      const targetParallaxY = Number(current.dataset.targetParallaxY ?? 0);

      const nextSpotX = spotX + (targetSpotX - spotX) * 0.14;
      const nextSpotY = spotY + (targetSpotY - spotY) * 0.14;
      const nextParallaxX = parallaxX + (targetParallaxX - parallaxX) * 0.14;
      const nextParallaxY = parallaxY + (targetParallaxY - parallaxY) * 0.14;

      current.dataset.spotX = String(nextSpotX);
      current.dataset.spotY = String(nextSpotY);
      current.dataset.parallaxX = String(nextParallaxX);
      current.dataset.parallaxY = String(nextParallaxY);
      current.style.setProperty("--spot-x", `${nextSpotX}%`);
      current.style.setProperty("--spot-y", `${nextSpotY}%`);
      current.style.setProperty("--parallax-x", `${nextParallaxX}px`);
      current.style.setProperty("--parallax-y", `${nextParallaxY}px`);

      const remaining =
        Math.abs(targetSpotX - nextSpotX) +
        Math.abs(targetSpotY - nextSpotY) +
        Math.abs(targetParallaxX - nextParallaxX) +
        Math.abs(targetParallaxY - nextParallaxY);

      if (remaining > 0.08) {
        frameRef.current = window.requestAnimationFrame(animate);
      } else {
        frameRef.current = null;
      }
    };

    frameRef.current = window.requestAnimationFrame(animate);
  };

  const canAnimate = () =>
    window.matchMedia("(min-width: 1024px)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!canAnimate()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const normalizedX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const normalizedY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    setAmbientTarget(
      normalizedX * 100,
      normalizedY * 100,
      (normalizedX - 0.5) * 10,
      (normalizedY - 0.5) * 8
    );
  };

  const handlePointerLeave = () => {
    if (!canAnimate()) return;
    setAmbientTarget(defaultSpot.x, defaultSpot.y, 0, 0);
  };

  const ambientStyle = {
    "--spot-x": `${defaultSpot.x}%`,
    "--spot-y": `${defaultSpot.y}%`,
    "--parallax-x": "0px",
    "--parallax-y": "0px",
  } as React.CSSProperties;

  return (
    <section
      ref={sectionRef}
      data-spot-x={defaultSpot.x}
      data-spot-y={defaultSpot.y}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={ambientStyle}
      className="auth-emerald-canvas relative hidden min-h-screen overflow-hidden bg-gradient-to-br from-[#06281e] via-[#083525] to-[#0b3d2e] text-white lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col lg:px-10 lg:py-9 xl:px-14 xl:py-10"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(circle at var(--spot-x) var(--spot-y), rgba(52,211,153,0.22), transparent 42%)",
        }}
      />
      <div className="auth-emerald-grid pointer-events-none absolute -inset-2 opacity-[0.12]" />

      <div className="relative z-10 shrink-0">
        <Image
          src="/brand/kosly-logo-untuk-latar-gelap.svg"
          alt="Kosly"
          width={142}
          height={44}
          className="h-9 w-auto"
          priority
        />
        <h1 className="mt-7 max-w-xl text-3xl font-extrabold leading-[1.12] tracking-tight xl:text-[42px]">
          {isLogin
            ? "Kondisi kos, jelas dalam satu pandang."
            : "Kamar dan penghuni, tertata lebih mudah."}
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-emerald-50/75 xl:text-[15px]">
          {isLogin
            ? "Pantau pemasukan, grafik tren, dan status tagihan dari satu dashboard."
            : "Mulai kelola kamar, penghuni, dan tagihan dalam satu alur yang rapi."}
        </p>
      </div>

      <div className="relative z-10 mt-7 min-h-0 flex-1">
        <div className="h-full overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-2.5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-md">
          <div className="flex h-8 items-center gap-1.5 rounded-t-lg border-b border-white/10 bg-[#f8fafc] px-3">
            <span className="h-2 w-2 rounded-full bg-[#ff7a76]" />
            <span className="h-2 w-2 rounded-full bg-[#ffc65b]" />
            <span className="h-2 w-2 rounded-full bg-[#54c987]" />
            <span className="ml-3 truncate rounded bg-white px-2 py-0.5 text-[8px] text-slate-500 shadow-sm">
              app.kosly.web.id
            </span>
          </div>
          <div className="relative h-[calc(100%-2rem)] overflow-hidden rounded-b-lg bg-white">
            <Image
              src="/dashboard.png"
              alt={isLogin ? "Dashboard Kosly menampilkan ringkasan pemasukan dan tren" : "Dashboard Kosly untuk pengelolaan kamar dan tagihan"}
              fill
              priority
              sizes="(min-width: 1024px) 55vw, 0px"
              className={isLogin ? "object-cover object-[50%_18%]" : "object-cover object-[50%_55%]"}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
