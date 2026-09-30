"use client";

/**
 * The one sign-in form — for every account, in every system.
 *
 * There is no role to choose. The account's system, organization and role are
 * all decided AFTER the credentials are accepted (lib/loginResolver.ts), and
 * `/dashboard` routes from there: an organization's administrator to App
 * Management, a legacy account to the screens it has always had.
 *
 * ── Why the fields are uncontrolled ─────────────────────────────────────────
 * The button used to be enabled from React state that only `onChange` fed. A
 * browser that fills the fields itself — Chrome's autofill before the first
 * click, a password manager, a back/forward restore — does not fire it, so the
 * page showed filled fields under a disabled button, and the first click on
 * that button did nothing at all.
 *
 * Now the fields' own values are the truth. They are read on every input,
 * change, focus and key; on the browser's autofill signal (`:-webkit-autofill`
 * starts an animation, see globals.css `auth-autofill-*`); after a page is
 * restored; and — at submit — directly, which also covers the password Chrome
 * holds back from scripts until the first user gesture. The button is disabled
 * only while a field is empty and while a sign-in is in flight — never while
 * anything else (branding, the tenant) is still loading.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { login, LoginError } from "../lib/auth";
import type { LoginFailure, LoginStep } from "../lib/loginResolver";

type Phase = "idle" | LoginStep | "success";
type Tone = "error" | "warning" | "info";

interface Problem {
  tone: Tone;
  title: string;
  message: string;
  /** The fields the problem is about, for `aria-invalid`. */
  fields: ("email" | "password")[];
}

/** The names globals.css gives the animations `:-webkit-autofill` starts and stops. */
const AUTOFILL_START = "auth-autofill-start";
const AUTOFILL_CANCEL = "auth-autofill-cancel";

/** How each refusal is presented. The sentence itself comes from the resolver. */
const FAILURE: Record<LoginFailure, { tone: Tone; title: string }> = {
  invalid: { tone: "error", title: "Couldn't sign you in" },
  rejected: { tone: "error", title: "Registration not approved" },
  pending: { tone: "info", title: "Waiting for approval" },
  organization: { tone: "info", title: "Use your organization's sign-in" },
  unattached: { tone: "info", title: "Not linked to an institute yet" },
  context: { tone: "error", title: "Couldn't open your account" },
  closing: { tone: "info", title: "This institute's account is unavailable" },
  learner: { tone: "info", title: "This account is for the learning app" },
  throttled: { tone: "warning", title: "Too many attempts" },
  unavailable: { tone: "warning", title: "Can't reach the service" },
  unconfigured: { tone: "warning", title: "Sign-in unavailable" },
};

const PHASE_LABEL: Record<Phase, string> = {
  idle: "Sign in",
  verifying: "Signing in…",
  resolving: "Checking your account…",
  success: "Signed in",
};

const TONE_STYLE: Record<Tone, { box: string; icon: string; title: string }> = {
  error: { box: "border-red-200 bg-red-50/90", icon: "text-red-500", title: "text-red-800" },
  warning: { box: "border-amber-200 bg-amber-50/90", icon: "text-amber-500", title: "text-amber-900" },
  info: { box: "border-sky-200 bg-sky-50/90", icon: "text-sky-500", title: "text-sky-900" },
};

/** Is the browser showing an autofilled value it has not handed to scripts yet? */
function browserAutofilled(el: HTMLInputElement): boolean {
  for (const selector of [":autofill", ":-webkit-autofill"]) {
    try {
      if (el.matches(selector)) return true;
    } catch {
      // This browser does not know that pseudo-class.
    }
  }
  return false;
}

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const ICONS = {
  mail: "M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75",
  lock: "M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z",
  eye: "M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff:
    "M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88",
  arrow: "M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3",
  check: "m4.5 12.75 6 6 9-13.5",
  alert:
    "M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z",
  info: "m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z",
  warning:
    "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z",
  capsLock: "M4.5 10.5 12 3m0 0 7.5 7.5M12 3v18",
};

function Spinner() {
  return (
    <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export default function LoginForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const autofilled = useRef(new Set<string>());
  const busyRef = useRef(false);

  const [filled, setFilled] = useState({ email: false, password: false });
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const shake = useAnimationControls();

  const busy = phase !== "idle";
  const ready = filled.email && filled.password;

  /** Read both fields as the browser holds them now. */
  const sync = useCallback(() => {
    const has = (el: HTMLInputElement | null) =>
      !!el && (el.value.trim() !== "" || autofilled.current.has(el.id) || browserAutofilled(el));
    const next = { email: has(emailRef.current), password: has(passwordRef.current) };
    setFilled((prev) => (prev.email === next.email && prev.password === next.password ? prev : next));
  }, []);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const onInput = (event: Event) => {
      // Typing replaces whatever the browser filled in…
      const id = (event.target as HTMLElement | null)?.id;
      if (id) autofilled.current.delete(id);
      // …and answers a complaint about what was typed ("incorrect", "missing").
      // One about the service (unreachable, too many attempts) stays until the
      // next try says otherwise.
      setProblem((current) => (current && current.fields.length ? null : current));
      sync();
    };
    const onAnimation = (event: Event) => {
      const { animationName, target } = event as AnimationEvent;
      const id = (target as HTMLElement | null)?.id;
      if (!id) return;
      if (animationName === AUTOFILL_START) autofilled.current.add(id);
      else if (animationName === AUTOFILL_CANCEL) autofilled.current.delete(id);
      else return;
      sync();
    };
    const passive = ["change", "focusin", "focusout", "keyup"];
    form.addEventListener("input", onInput);
    for (const type of passive) form.addEventListener(type, sync);
    form.addEventListener("animationstart", onAnimation);
    window.addEventListener("pageshow", sync);
    // Values the browser restored or filled before this effect ran.
    sync();
    const frame = window.requestAnimationFrame(sync);
    return () => {
      form.removeEventListener("input", onInput);
      for (const type of passive) form.removeEventListener(type, sync);
      form.removeEventListener("animationstart", onAnimation);
      window.removeEventListener("pageshow", sync);
      window.cancelAnimationFrame(frame);
    };
  }, [sync]);

  // A small shake when a sign-in is refused — never for anyone who asked the
  // system for less motion. Imperative, so the form (and what is typed in it)
  // is never re-mounted to replay it.
  useEffect(() => {
    if (attempt > 0 && !reduceMotion) void shake.start({ x: [0, -7, 7, -4, 4, 0], transition: { duration: 0.4 } });
  }, [attempt, reduceMotion, shake]);

  function trackCapsLock(event: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof event.getModifierState === "function") setCapsLock(event.getModifierState("CapsLock"));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;

    // What is in the fields now — including anything the browser filled in.
    const email = emailRef.current?.value.trim() ?? "";
    const password = passwordRef.current?.value ?? "";
    if (!email || !password) {
      setProblem({
        tone: "error",
        title: "Missing details",
        message: !email ? "Enter your email address." : "Enter your password.",
        fields: [!email ? "email" : "password"],
      });
      setAttempt((n) => n + 1);
      (!email ? emailRef : passwordRef).current?.focus();
      sync();
      return;
    }

    busyRef.current = true;
    setProblem(null);
    setHelpOpen(false);
    setPhase("verifying");
    try {
      await login({ email, password }, { onStep: (step) => setPhase(step) });
      setPhase("success");
      // A full page load: every module reads the new session from scratch —
      // including which system its requests go to.
      window.location.replace("/dashboard");
    } catch (err) {
      busyRef.current = false;
      setPhase("idle");
      const reason: LoginFailure | null = err instanceof LoginError ? err.reason : null;
      const shown = reason ? FAILURE[reason] : { tone: "error" as Tone, title: "Couldn't sign you in" };
      setProblem({
        tone: shown.tone,
        title: shown.title,
        // Only the resolver's own sentences reach the screen — never an
        // exception's text, which could carry internals.
        message: err instanceof LoginError ? err.message : "Sign-in failed. Please try again.",
        fields: reason === "invalid" ? ["email", "password"] : [],
      });
      setAttempt((n) => n + 1);
      if (reason === "invalid") {
        window.requestAnimationFrame(() => {
          passwordRef.current?.focus();
          passwordRef.current?.select();
        });
      }
    }
  }

  const buttonState = busy ? (phase === "success" ? "success" : "busy") : ready ? "ready" : "empty";
  const describedBy = problem ? "login-problem" : undefined;

  return (
    <motion.form
      ref={formRef}
      onSubmit={handleSubmit}
      className="space-y-5"
      noValidate
      data-testid="login-form"
      data-phase={phase}
      aria-busy={busy}
      animate={shake}
    >
      <AnimatePresence initial={false}>
        {problem ? (
          <motion.div
            key="problem"
            id="login-problem"
            role="alert"
            initial={reduceMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className={`flex gap-3 rounded-2xl border px-4 py-3 ${TONE_STYLE[problem.tone].box}`}
          >
            <Icon
              d={problem.tone === "error" ? ICONS.alert : problem.tone === "warning" ? ICONS.warning : ICONS.info}
              className={`mt-0.5 h-5 w-5 flex-none ${TONE_STYLE[problem.tone].icon}`}
            />
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${TONE_STYLE[problem.tone].title}`}>{problem.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-700" data-testid="login-error">
                {problem.message}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="auth-field">
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
          Email
        </label>
        <div className="relative">
          <span className="auth-field-icon pointer-events-none absolute inset-y-0 left-3.5 flex items-center">
            <Icon d={ICONS.mail} />
          </span>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            placeholder="you@institute.edu"
            readOnly={busy}
            aria-invalid={problem?.fields.includes("email") ? true : undefined}
            aria-describedby={describedBy}
            className="auth-input"
          />
        </div>
      </div>

      <div className="auth-field">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <button
            type="button"
            onClick={() => setHelpOpen((open) => !open)}
            className="auth-link text-xs font-semibold"
            aria-expanded={helpOpen}
            aria-controls="login-help"
          >
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <span className="auth-field-icon pointer-events-none absolute inset-y-0 left-3.5 flex items-center">
            <Icon d={ICONS.lock} />
          </span>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Your password"
            readOnly={busy}
            onKeyDown={trackCapsLock}
            onKeyUp={trackCapsLock}
            onBlur={() => setCapsLock(false)}
            aria-invalid={problem?.fields.includes("password") ? true : undefined}
            aria-describedby={[describedBy, capsLock ? "login-capslock" : null].filter(Boolean).join(" ") || undefined}
            className="auth-input pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            className="auth-reveal absolute inset-y-0 right-1.5 my-auto flex h-9 w-9 items-center justify-center rounded-xl"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            aria-controls="password"
            data-testid="password-toggle"
          >
            <Icon d={showPassword ? ICONS.eyeOff : ICONS.eye} className="h-[18px] w-[18px]" />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {capsLock ? (
            <motion.p
              key="caps"
              id="login-capslock"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-700"
            >
              <Icon d={ICONS.capsLock} className="h-3.5 w-3.5" />
              Caps Lock is on
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {helpOpen ? (
          <motion.div
            key="help"
            id="login-help"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            className="overflow-hidden"
          >
            <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-200">
              Ask your institute&apos;s administrator to send you a password reset link. It works once, and you choose
              the new password yourself — nobody else ever sees it.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div>
        <button
          type="submit"
          disabled={busy || !ready}
          aria-busy={busy}
          data-state={buttonState}
          data-testid="login-submit"
          className="auth-submit group"
        >
          <span className="relative z-10 flex items-center gap-2">
            {phase === "success" ? (
              <motion.span
                initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex"
              >
                <Icon d={ICONS.check} className="h-5 w-5" />
              </motion.span>
            ) : busy ? (
              <Spinner />
            ) : null}
            <span>{PHASE_LABEL[phase]}</span>
            {!busy ? (
              <Icon d={ICONS.arrow} className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            ) : null}
          </span>
        </button>
        <p className="mt-3 min-h-[1.25rem] text-center text-xs text-slate-500" role="status" aria-live="polite" data-testid="login-status">
          {phase === "verifying"
            ? "Checking your details…"
            : phase === "resolving"
              ? "Finding your account and institute…"
              : phase === "success"
                ? "Opening your dashboard…"
                : ""}
        </p>
      </div>
    </motion.form>
  );
}
