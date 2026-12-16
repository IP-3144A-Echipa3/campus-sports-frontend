const PHONE_REGEX = /^(\+40|0)[237]\d{8}$/;

export const PHONE_VALIDATION_ERROR =
  "Numărul de telefon nu este valid (ex: 0740123456 sau +40740123456).";

export function validateOptionalPhone(rawPhone: string): {
  isValid: boolean;
  normalized: string;
} {
  const normalized = rawPhone.replace(/[\s-]/g, "");
  if (!normalized) {
    return { isValid: true, normalized: "" };
  }
  return {
    isValid: PHONE_REGEX.test(normalized),
    normalized,
  };
}
