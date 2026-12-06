// Form checks and the messages people see on the login pages.
//
// Two rules keep the messages from helping anyone guess accounts:
// a failed sign-in never says whether the email or the password was wrong,
// and "forgot password" gives the same answer whether or not the email has
// an account.

export const MIN_PASSWORD_LENGTH = 8;
/** Supabase (bcrypt) ignores anything past 72 bytes; refuse rather than silently cut. */
export const MAX_PASSWORD_BYTES = 72;

/** What Supabase's auth errors carry that matters here. */
export interface AuthProblem {
  code?: string;
  status?: number;
  name?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailProblem(email: string): string | null {
  const value = email.trim();
  if (!value) return "Enter your email.";
  if (!EMAIL.test(value)) return "Enter a valid email address, like name@example.com.";
  return null;
}

export function passwordProblem(password: string): string | null {
  return password ? null : "Enter your password.";
}

export interface NewPasswordProblem {
  field: "password" | "confirm";
  message: string;
}

export function newPasswordProblem(password: string, confirm: string): NewPasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { field: "password", message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return { field: "password", message: "Use a shorter password (72 characters at most)." };
  }
  if (!password.trim()) {
    return { field: "password", message: "A password can't be only spaces." };
  }
  if (password !== confirm) {
    return { field: "confirm", message: "The passwords don't match." };
  }
  return null;
}

const UNREACHABLE = "Couldn't reach the login service. Check your connection and try again.";
const TOO_MANY = "Too many tries. Wait a minute, then try again.";

function unreachable(problem: AuthProblem): boolean {
  return problem.name === "AuthRetryableFetchError" || problem.status === 0;
}

function tooMany(problem: AuthProblem): boolean {
  return problem.status === 429 || (problem.code ?? "").startsWith("over_");
}

export function signInMessage(problem: AuthProblem): string {
  if (unreachable(problem)) return UNREACHABLE;
  if (tooMany(problem)) return TOO_MANY;
  // Only a correct password gets this far, so it reveals nothing to a guesser.
  if (problem.code === "email_not_confirmed") return "Confirm your email first. Look for the link in your inbox.";
  if (problem.code === "invalid_credentials" || problem.status === 400) {
    return "That email and password don't match. Try again, or reset your password.";
  }
  return "Couldn't sign you in. Try again in a moment.";
}

/** Shown after "Send reset link", whether or not the email has an account. */
export const RESET_LINK_SENT =
  "If an account exists for that email, a link to reset the password is on its way. It can take a minute to arrive, and it works once.";

/** null means: show RESET_LINK_SENT. */
export function resetRequestMessage(problem: AuthProblem | null): string | null {
  if (!problem) return null;
  if (unreachable(problem)) return UNREACHABLE;
  if (tooMany(problem)) return "Too many reset emails were sent recently. Wait a few minutes, then try again.";
  return null;
}

export function newPasswordMessage(problem: AuthProblem): string {
  if (unreachable(problem)) return UNREACHABLE;
  if (tooMany(problem)) return TOO_MANY;
  if (problem.code === "same_password") return "That's your current password. Choose a new one.";
  if (problem.code === "weak_password") return "That password is too easy to guess. Try a longer one.";
  if (problem.code === "session_not_found" || problem.code === "session_expired" || problem.status === 401 || problem.status === 403) {
    return "This reset link has expired. Ask for a new one.";
  }
  return "Couldn't change the password. Try again in a moment.";
}

/** Notes on the sign-in page, from /login?notice=… */
export function loginNotice(notice: string | null): { tone: "info" | "error"; text: string } | null {
  if (notice === "signed-out") return { tone: "info", text: "You're signed out." };
  if (notice === "expired") return { tone: "info", text: "Your session ended. Sign in again to continue." };
  if (notice === "link") return { tone: "error", text: "That link has expired or was already used. Ask for a new one below." };
  return null;
}
