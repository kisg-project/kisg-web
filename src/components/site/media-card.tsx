import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight02Icon, ImageNotFound01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export function MediaCard({
  href,
  title,
  image,
  meta,
  badge,
  children,
}: {
  href: string;
  title: string;
  image: { src: string; alt: string } | null;
  meta?: ReactNode;
  badge?: string;
  children?: ReactNode;
}) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-card outline-offset-4 outline-ring transition-colors duration-200 hover:border-primary-300 has-[a:focus-visible]:outline-2">
      <div className="relative aspect-[3/2] overflow-hidden bg-primary-50">
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Icon icon={ImageNotFound01Icon} aria-hidden="true" className="size-8" />
          </div>
        )}
        {badge ? (
          <span className="absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary-900">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5 sm:p-6">
        {meta ? <p className="text-sm text-muted-foreground">{meta}</p> : null}
        <h3 className="text-title text-primary-950">
          <Link
            href={href}
            className="decoration-highlight decoration-2 underline-offset-[6px] group-hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {title}
          </Link>
        </h3>
        {children ? (
          <div className="text-[0.9375rem] text-subtle-foreground">{children}</div>
        ) : null}
        <span
          aria-hidden="true"
          className="mt-auto inline-flex items-center gap-2 pt-3 text-sm font-semibold text-primary-800"
        >
          Selengkapnya
          <Icon
            icon={ArrowRight02Icon}
            className="size-4 transition-transform duration-200 group-hover:translate-x-1"
          />
        </span>
      </div>
    </article>
  );
}
