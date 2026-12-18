export function isValidEmail(email: string): boolean {
  if (typeof email !== "string") return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= 150;
}

export function sanitizeString(val: any, maxLength: number = 255): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLength);
}

export function isValidUuid(id: string): boolean {
  if (typeof id !== "string") return false;
  // UUID v4 or general 36-char uuid / alphanumeric id check
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const alphanumericIdRegex = /^[a-zA-Z0-9_-]{1,100}$/;
  return uuidRegex.test(id) || alphanumericIdRegex.test(id);
}

export function isValidNumber(val: any, min: number = 0, max: number = 1000000000): boolean {
  const num = Number(val);
  return !isNaN(num) && isFinite(num) && num >= min && num <= max;
}

export function isValidStrictNumber(val: any, min: number = 0, max: number = 1000000000): boolean {
  if (typeof val !== "number" && typeof val !== "string") return false;
  if (typeof val === "string" && val.trim() === "") return false;
  const num = Number(val);
  return !isNaN(num) && isFinite(num) && num >= min && num <= max;
}

export function isValidInteger(val: any, min: number = 0, max: number = 1000000): boolean {
  if (typeof val !== "number" && typeof val !== "string") return false;
  if (typeof val === "string" && val.trim() === "") return false;
  const num = Number(val);
  return !isNaN(num) && isFinite(num) && Number.isInteger(num) && num >= min && num <= max;
}

export function isValidEnum<T extends string>(val: any, allowedValues: readonly T[]): val is T {
  return typeof val === "string" && (allowedValues as readonly string[]).includes(val);
}
