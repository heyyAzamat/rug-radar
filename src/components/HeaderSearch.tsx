"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Arrow } from "./Logo";
import { SearchBox } from "./SearchBox";

/** Compact search in the nav — hidden on the home page, which has the big one. */
export function HeaderSearch() {
  if (usePathname() === "/")
    return (
      <Link href="/#check" className="btn py-1.5 text-sm">
        Check a token <Arrow className="h-3.5 w-3.5" />
      </Link>
    );
  return (
    <div className="w-full md:w-72">
      <SearchBox compact />
    </div>
  );
}
