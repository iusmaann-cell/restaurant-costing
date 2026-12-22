import Link from "next/link";
import { Icon } from "./Icon";

export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-emerald-700 hover:underline">
            <Icon name="left" size={18} />
            {back.label}
          </Link>
        )}
        <h1 className="text-[26px] leading-tight font-extrabold tracking-tight text-balance md:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-[70ch] text-[15px] text-stone-500 md:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
