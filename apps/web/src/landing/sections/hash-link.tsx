"use client";

import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";

function scrollToHash(hash: string) {
  const id = hash.slice(1);
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";

  if (!id || id === "top") {
    window.scrollTo({ top: 0, behavior });

    return;
  }

  const target = document.getElementById(id);
  if (!target) return;

  const header = document.querySelector("[data-site-header]");
  const offset = (header instanceof HTMLElement ? header.offsetHeight : 0) + 16;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;

  window.scrollTo({ top, behavior });
}

type HashLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export const HashLink = forwardRef<HTMLAnchorElement, HashLinkProps>(function HashLink(
  { href, onClick, ...props },
  ref,
) {
  return (
    <a
      ref={ref}
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || !href.startsWith("#")) return;
        event.preventDefault();
        scrollToHash(href);
      }}
      {...props}
    />
  );
});
