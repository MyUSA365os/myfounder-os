import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { safeHttpUrl } from "@/lib/command-center";

export type FieldDef = {
  name: string;
  label: string;
  kind: "text" | "textarea" | "select" | "int" | "money" | "date" | "checkbox" | "url";
  options?: readonly { value: string; label: string }[];
  required?: boolean;
  /** Empty input is stored as "no value" rather than 0. */
  nullable?: boolean;
  wide?: boolean;
  hint?: string;
  maxLength?: number;
};
export type FormValues = Record<string, string | boolean>;

export const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** Turns a saved row into editable form values. Money is shown in dollars. */
export function toFormValues(
  fields: readonly FieldDef[],
  record: Record<string, unknown> | null,
  defaults: FormValues,
): FormValues {
  const values: FormValues = {};
  for (const f of fields) {
    const raw = record ? record[f.name] : defaults[f.name];
    if (f.kind === "checkbox") values[f.name] = raw === true;
    else if (f.kind === "money" && record)
      values[f.name] = typeof raw === "number" ? String(raw / 100) : "";
    else values[f.name] = raw === null || raw === undefined ? "" : String(raw);
  }
  return values;
}

/** Validates and converts form values to database values. Returns an error message instead when invalid. */
export function fromFormValues(
  fields: readonly FieldDef[],
  values: FormValues,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = values[f.name];
    if (f.kind === "checkbox") {
      data[f.name] = raw === true;
      continue;
    }
    const text = typeof raw === "string" ? raw.trim() : "";
    if (f.required && !text) return { ok: false, error: `${f.label} is required.` };
    if (f.kind === "money" || f.kind === "int") {
      if (!text) {
        data[f.name] = f.nullable ? null : 0;
        continue;
      }
      const n = Number(text.replace(/[$,]/g, ""));
      if (!Number.isFinite(n) || n < 0)
        return { ok: false, error: `${f.label} must be a number of zero or more.` };
      data[f.name] = f.kind === "money" ? Math.round(n * 100) : Math.round(n);
    } else if (f.kind === "url") {
      if (!text) data[f.name] = null;
      else {
        const url = safeHttpUrl(text);
        if (!url) return { ok: false, error: `${f.label} must be a full http or https link.` };
        data[f.name] = url;
      }
    } else {
      data[f.name] = text || (f.required ? text : null);
    }
  }
  return { ok: true, data };
}

export function RecordDialog({
  title,
  description,
  notice,
  fields,
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  title: string;
  description: string;
  notice?: string;
  fields: readonly FieldDef[];
  initial: FormValues;
  saving: boolean;
  onClose: () => void;
  /** Return an error message to keep the dialog open. */
  onSubmit: (values: FormValues) => Promise<string | null>;
}) {
  const [values, setValues] = useState<FormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (name: string, value: string | boolean) =>
    setValues((current) => ({ ...current, [name]: value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setError(await onSubmit(values));
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {notice && (
          <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
            {notice}
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const id = `cc-${f.name}`;
              const value = values[f.name];
              if (f.kind === "checkbox") {
                return (
                  <label key={f.name} htmlFor={id} className="flex items-center gap-2 text-sm">
                    <input
                      id={id}
                      type="checkbox"
                      className="h-4 w-4 rounded border-input accent-[var(--accent)]"
                      checked={value === true}
                      onChange={(e) => set(f.name, e.target.checked)}
                    />
                    {f.label}
                  </label>
                );
              }
              const text = typeof value === "string" ? value : "";
              return (
                <div
                  key={f.name}
                  className={f.wide || f.kind === "textarea" ? "sm:col-span-2" : undefined}
                >
                  <Label htmlFor={id}>
                    {f.label}
                    {f.required && <span className="text-destructive"> *</span>}
                  </Label>
                  <div className="mt-1.5">
                    {f.kind === "textarea" ? (
                      <Textarea
                        id={id}
                        rows={3}
                        value={text}
                        maxLength={f.maxLength ?? 4000}
                        onChange={(e) => set(f.name, e.target.value)}
                      />
                    ) : f.kind === "select" ? (
                      <select
                        id={id}
                        className={selectClass}
                        value={text}
                        onChange={(e) => set(f.name, e.target.value)}
                      >
                        {f.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id={id}
                        type={f.kind === "date" ? "date" : f.kind === "url" ? "url" : "text"}
                        inputMode={
                          f.kind === "money" ? "decimal" : f.kind === "int" ? "numeric" : undefined
                        }
                        placeholder={f.kind === "url" ? "https://" : undefined}
                        value={text}
                        maxLength={f.maxLength ?? 500}
                        onChange={(e) => set(f.name, e.target.value)}
                      />
                    )}
                  </div>
                  {f.hint && <p className="mt-1 text-xs text-muted-foreground">{f.hint}</p>}
                </div>
              );
            })}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
