"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface HeroSlide {
  id: string;
  label: string;
  image: {
    desktopSrcSet: string | undefined;
    mobileSrcSet: string | undefined;
    src: string;
    sizes: string | undefined;
    alt: string;
  };
  content: ReactNode;
  aside?: ReactNode;
}

const INTERVAL_MS = 7000;

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
}

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useReducedMotion();
  const count = slides.length;
  const autoplay = count > 1 && !stopped && !hovered && !reducedMotion;

  const go = useCallback(
    (next: number) => {
      setIndex(((next % count) + count) % count);
    },
    [count],
  );

  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setTimeout(() => {
      go(index + 1);
    }, INTERVAL_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [autoplay, go, index]);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Banner utama"
      className="relative isolate grid min-h-hero overflow-hidden bg-primary-50 text-primary-950"
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
      onFocus={() => {
        setHovered(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          setStopped(true);
          go(index + (event.key === "ArrowRight" ? 1 : -1));
        }
      }}
    >
      <div aria-live={autoplay ? "off" : "polite"} className="col-start-1 row-start-1 grid">
        {slides.map((slide, slideIndex) => {
          const active = slideIndex === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${String(slideIndex + 1)} dari ${String(count)}: ${slide.label}`}
              aria-hidden={!active}
              inert={!active}
              className={cn(
                "col-start-1 row-start-1 grid transition-opacity duration-700 ease-out",
                active ? "z-10 opacity-100" : "z-0 opacity-0",
              )}
            >
              <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-10 pb-20 sm:px-6 sm:pt-14 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pt-14 lg:pb-24">
                <div className="lg:col-span-6 xl:col-span-5">{slide.content}</div>
                <div className="relative lg:col-span-6 xl:col-span-7">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-primary-100 lg:aspect-[5/4] xl:aspect-[4/3]">
                    <picture>
                      <source
                        media="(min-width: 768px), (orientation: landscape)"
                        srcSet={slide.image.desktopSrcSet}
                        sizes={slide.image.sizes}
                      />
                      <source srcSet={slide.image.mobileSrcSet} sizes={slide.image.sizes} />
                      <img
                        src={slide.image.src}
                        alt={slide.image.alt}
                        sizes={slide.image.sizes}
                        fetchPriority={slideIndex === 0 ? "high" : "low"}
                        loading={slideIndex === 0 ? "eager" : "lazy"}
                        decoding="async"
                        className={cn(
                          "absolute inset-0 size-full object-cover object-[50%_60%] transition-transform duration-[9000ms] ease-out",
                          active ? "scale-[1.04]" : "scale-100",
                        )}
                      />
                    </picture>
                  </div>
                  {slide.aside ? (
                    <div className="relative -mt-12 px-4 sm:absolute sm:bottom-5 sm:left-5 sm:mt-0 sm:px-0">
                      {slide.aside}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-4 px-4 pb-5 sm:px-6 sm:pb-6 lg:px-8">
            <p aria-hidden="true" className="text-sm font-semibold text-primary-800 tabular-nums">
              {String(index + 1).padStart(2, "0")}
              <span className="mx-2 text-primary-300">/</span>
              {String(count).padStart(2, "0")}
            </p>
            <div className="pointer-events-auto flex items-center">
              {slides.map((slide, slideIndex) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Tampilkan banner ${String(slideIndex + 1)}`}
                  aria-current={slideIndex === index ? "true" : undefined}
                  onClick={() => {
                    setStopped(true);
                    go(slideIndex);
                  }}
                  className="group flex h-11 min-w-10 items-center justify-center px-1"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-1.5 rounded-full transition-[width,background-color] duration-500",
                      slideIndex === index
                        ? "w-10 bg-primary"
                        : "w-5 bg-primary-200 group-hover:bg-primary-400",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
