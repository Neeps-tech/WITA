// Shared admin password rules (used by reset, invite and change-password).

export const PASSWORD_MIN_LENGTH = 12;

export function passwordProblem(password, email = "") {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > 128) {
    return "Use 128 characters or fewer.";
  }
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes < 3) {
    return "Mix at least three of: lowercase, uppercase, numbers and symbols.";
  }
  const localPart = String(email).split("@")[0].toLowerCase();
  if (localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
    return "Don't include your email address in the password.";
  }
  if (/^(.)\1+$/.test(password) || /password|123456|qwerty/i.test(password)) {
    return "That password is too easy to guess.";
  }
  return "";
}
