import { z } from "zod";

/** Empty form fields become undefined so optional() works as expected. */
export const optionalText = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v),
  z.string().max(500).optional(),
);
export const requiredText = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v),
  z.string().min(1, "Required").max(200),
);
export const decimal = (opts: { min?: number; max?: number; label: string }) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/,/g, "").trim() : v),
    z.coerce
      .number({ error: `${opts.label} must be a number` })
      .refine((n) => Number.isFinite(n), `${opts.label} must be a number`)
      .refine((n) => opts.min == null || n >= opts.min, `${opts.label} must be at least ${opts.min}`)
      .refine((n) => opts.max == null || n <= opts.max, `${opts.label} must be at most ${opts.max}`),
  );

export function firstError(err: z.ZodError): string {
  const i = err.issues[0];
  return i ? i.message : "Invalid input";
}

/** Translate Prisma unique-constraint errors to a friendly message. */
export function dbError(e: unknown, what: string): string {
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return `A ${what} with that name or code already exists.`;
  if (code === "P2003") return `This ${what} is still in use.`;
  console.error(e);
  return "Something went wrong while saving. Please try again.";
}
