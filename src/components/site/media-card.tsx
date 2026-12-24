import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight02Icon, ImageNotFound01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";

interface MediaCardProps {
  href: string;
  title: string;
  image: { src: string; alt: string } | null;
  meta?: ReactNode;
  badge?: string;
  variant?: "default" | "overlay" | "feature";
  children?: ReactNode;
}

const sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";

function Cover({ image, className }: { image: MediaCardProps["image"]; className?: string }) {
  return image ? (
    <Image
      src={image.src}
      alt={image.alt}
      fill
      sizes={sizes}
      className={cn(
        "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]",
        className,
      )}
    />
  ) : (
    <div className="flex size-full items-center justify-center text-muted-foreground">
      <Icon icon={ImageNotFound01Icon} aria-hidden="true" className="size-8" />
    </div>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="absolute top-4 left-4 z-10 rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary-900">
      {children}
    </span>
  );
}

function TitleLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="decoration-highlight decoration-2 underline-offset-[6px] group-hover:underline after:absolute after:inset-0 after:z-20 after:content-[''] focus-visible:outline-none"
    >
      {children}
    </Link>
  );
}

export function MediaCard({
  href,
  title,
  image,
  meta,
  badge,
  variant = "default",
  children,
}: MediaCardProps) {
  if (variant === "overlay") {
    return (
      <article className="group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-2xl bg-primary-900 p-6 text-white outline-offset-4 outline-ring has-[a:focus-visible]:outline-2 sm:p-7">
        <div className="absolute inset-0 -z-10">
          <Cover image={image} />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-primary-950/90 via-primary-950/40 to-primary-950/0"
        />
        {badge ? <Badge>{badge}</Badge> : null}
        {meta ? <p className="text-sm text-primary-100">{meta}</p> : null}
        <h3 className="mt-1 text-serif-title">
          <TitleLink href={href}>{title}</TitleLink>
        </h3>
        {children ? <div className="mt-2 text-sm text-primary-50">{children}</div> : null}
      </article>
    );
  }
  if (variant === "feature") {
    return (
      <article className="group relative grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-12">
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-primary-50 outline-offset-4 outline-ring group-has-[a:focus-visible]:outline-2 lg:col-span-7">
          <Cover image={image} />
          {badge ? <Badge>{badge}</Badge> : null}
        </div>
        <div className="flex flex-col gap-3 lg:col-span-5">
          {meta ? <p className="text-sm text-muted-foreground">{meta}</p> : null}
          <h3 className="text-headline text-primary-950">
            <TitleLink href={href}>{title}</TitleLink>
          </h3>
          {children ? (
            <div className="line-clamp-4 text-lead text-subtle-foreground">{children}</div>
          ) : null}
          <span
            aria-hidden="true"
            className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-primary-800"
          >
            Baca selengkapnya
            <Icon
              icon={ArrowRight02Icon}
              className="size-4 transition-transform duration-200 group-hover:translate-x-1"
            />
          </span>
        </div>
      </article>
    );
  }
  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-primary-50 outline-offset-4 outline-ring group-has-[a:focus-visible]:outline-2">
        <Cover image={image} />
        {badge ? <Badge>{badge}</Badge> : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 pt-5">
        {meta ? <p className="text-sm text-muted-foreground">{meta}</p> : null}
        <h3 className="text-title text-primary-950">
          <TitleLink href={href}>{title}</TitleLink>
        </h3>
        {children ? (
          <div className="line-clamp-3 text-[0.9375rem] text-subtle-foreground">{children}</div>
        ) : null}
        <span
          aria-hidden="true"
          className="mt-auto inline-flex items-center gap-2 pt-2 text-sm font-semibold text-primary-800"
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
