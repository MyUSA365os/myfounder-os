import type { ReactNode } from "react";
import { ExternalLink, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" onClick={onClick} aria-label={`Edit ${name}`}>
      <Pencil className="h-4 w-4" />
    </Button>
  );
}

export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-foreground underline underline-offset-4"
    >
      {children} <ExternalLink className="h-3 w-3" />
    </a>
  );
}

export function Fact({
  term,
  value,
  children,
}: {
  term: string;
  value: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {term}
      </dt>
      <dd className="mt-1 whitespace-pre-line text-sm text-foreground">
        {value?.trim() ? value : <span className="text-muted-foreground">Not recorded</span>}
        {children && <div className="mt-1">{children}</div>}
      </dd>
    </div>
  );
}

export function RankedRow({
  title,
  meta,
  recommendation,
  onOpen,
}: {
  title: string;
  meta: string;
  recommendation: string;
  onOpen: () => void;
}) {
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{meta}</p>
        <p className="mt-1 text-sm text-foreground">
          <span className="text-muted-foreground">Recommended: </span>
          {recommendation}
        </p>
      </div>
      <EditButton name={title} onClick={onOpen} />
    </li>
  );
}
