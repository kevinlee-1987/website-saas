"use client";

import { useRef, useState } from "react";
import { mediaSrc } from "@/lib/api";
import type { CarouselProps } from "@/lib/api";
import { SiteCTA } from "@/components/site/SiteCTA";
import { safeHref } from "./types";

// 轮播 / Slider(client):CSS scroll-snap 横向轨道 + 左右按钮 + 圆点。
// 无第三方依赖;触屏/鼠标可直接滑动,按钮/圆点驱动平滑滚动。
export function BlockCarousel({ slides }: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  if (slides.length === 0) return null;

  const go = (i: number) => {
    const n = (i + slides.length) % slides.length;
    const track = trackRef.current;
    if (track) track.scrollTo({ left: track.clientWidth * n, behavior: "smooth" });
    setIdx(n);
  };

  return (
    <section className="-mx-4">
      <div className="relative overflow-hidden">
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
          onScroll={(e) => {
            const t = e.currentTarget;
            if (t.clientWidth > 0) setIdx(Math.round(t.scrollLeft / t.clientWidth));
          }}
        >
          {slides.map((s, i) => {
            const href = safeHref(s.ctaUrl);
            return (
              <div key={i} className="relative w-full shrink-0 snap-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mediaSrc(s.image)}
                  alt={s.caption ?? ""}
                  className="aspect-[21/9] w-full object-cover"
                  loading={i === 0 ? "eager" : "lazy"}
                />
                {(s.caption || (s.ctaLabel && href)) && (
                  <div className="absolute inset-0 flex flex-col items-start justify-end gap-3 bg-gradient-to-t from-black/65 via-black/20 to-transparent p-6 sm:p-10">
                    {s.caption && (
                      <p className="max-w-2xl text-xl font-semibold text-white drop-shadow sm:text-2xl">
                        {s.caption}
                      </p>
                    )}
                    {s.ctaLabel && href && <SiteCTA href={href} label={s.ctaLabel} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张"
              onClick={() => go(idx - 1)}
              className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-xl text-white backdrop-blur transition hover:bg-black/60"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="下一张"
              onClick={() => go(idx + 1)}
              className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-xl text-white backdrop-blur transition hover:bg-black/60"
            >
              ›
            </button>
            <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`第 ${i + 1} 张`}
                  aria-current={i === idx}
                  onClick={() => go(i)}
                  className="grid h-6 w-6 place-items-center"
                >
                  {/* 视觉圆点 8px,但按钮命中区 24px 满足触控目标可访问性 */}
                  <span
                    className={`h-2 w-2 rounded-full transition ${i === idx ? "bg-white" : "bg-white/40"}`}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
