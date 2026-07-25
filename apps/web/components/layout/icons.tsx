import type { SVGProps } from "react";

/**
 * Minimal local icon set (stroke-based, 1.5px, 20x20 viewbox) so the shell
 * doesn't need an icon library dependency. Kept intentionally small — add
 * to this file rather than pulling in a package for one-off glyphs.
 */
function base(props: SVGProps<SVGSVGElement>) {
  return {
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...props,
  };
}

export function DocumentsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M6 2.5h5.5L15 6v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" />
      <path d="M11 2.5V6h4" />
      <path d="M7.25 10h5.5M7.25 12.75h5.5M7.25 15.5h3" />
    </svg>
  );
}

export function WorkbenchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="2.5" y="4" width="15" height="10" rx="1.25" />
      <path d="M2.5 8.25h15" />
      <circle cx="5.5" cy="6.125" r="0.5" fill="currentColor" stroke="none" />
      <circle cx="7.25" cy="6.125" r="0.5" fill="currentColor" stroke="none" />
      <path d="M7 17.5h6M10 14v3.5" />
    </svg>
  );
}

export function MenuIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 5.5h14M3 10h14M3 14.5h14" />
    </svg>
  );
}

export function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

export function SunIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="10" cy="10" r="3.25" />
      <path d="M10 2.75v1.75M10 15.5v1.75M4.4 4.4l1.24 1.24M14.36 14.36l1.24 1.24M2.75 10h1.75M15.5 10h1.75M4.4 15.6l1.24-1.24M14.36 5.64l1.24-1.24" />
    </svg>
  );
}

export function MoonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M16.5 12.5A6.75 6.75 0 0 1 7.5 3.5a6.75 6.75 0 1 0 9 9Z" />
    </svg>
  );
}

export function ChevronRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M7.5 4.5 13 10l-5.5 5.5" />
    </svg>
  );
}

export function PlusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

export function UploadIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M10 13V3.5M6.25 7.25 10 3.5l3.75 3.75" />
      <path d="M3.5 13.5v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

export function SearchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="8.75" cy="8.75" r="5.25" />
      <path d="m16.5 16.5-3.6-3.6" />
    </svg>
  );
}

export function TrashIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 6h11M8.25 6V4.25a1 1 0 0 1 1-1h1.5a1 1 0 0 1 1 1V6M6.5 6l.6 9a1 1 0 0 0 1 .95h3.8a1 1 0 0 0 1-.95l.6-9" />
      <path d="M8.5 9v4.5M11.5 9v4.5" />
    </svg>
  );
}

export function SignOutIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M8 17.5H4.75a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1H8" />
      <path d="M13.25 14 17 10.25 13.25 6.5" />
      <path d="M17 10.25H7.5" />
    </svg>
  );
}
