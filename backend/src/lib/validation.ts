import { z } from "zod";

/**
 * Optional free-text field. Empty strings become `null` so clearing a field in
 * the app clears it in the database; `undefined` means "leave unchanged".
 */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === "" ? null : value));

export const optionalEmail = () =>
  optionalText(254).refine(
    (value) => value == null || z.email().safeParse(value).success,
    "Enter a valid email address",
  );

export const optionalCountryCode = () =>
  z
    .string()
    .trim()
    .toUpperCase()
    .nullish()
    .transform((value) => (value === "" ? null : value))
    .refine(
      (value) => value == null || /^[A-Z]{2}$/.test(value),
      "Country must be a 2-letter ISO code",
    );

/** Maps a camelCase API body to snake_case columns, dropping undefined keys. */
export function toColumns(
  body: Record<string, unknown>,
  mapping: Record<string, string>,
): Record<string, unknown> {
  const columns: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(mapping)) {
    if (body[key] !== undefined) {
      columns[column] = body[key];
    }
  }
  return columns;
}
