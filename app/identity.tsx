"use client";
import { sharedEditing, profiles, workspaceKey } from "./preview-config";
import type { WebsiteAccount } from "./account-toolbar";
import {
  createContext,
  useContext,
  type ReactNode,
  useState,
  useEffect,
  useRef,
  type FormEvent,
} from "react";
import {
  accountLandingTarget,
  allowedAccountPage,
  processAccountCallback,
  requestAccountRecovery,
  completeAccountPassword,
  accountFailureMessage,
} from "../media-upload-account.mjs";
const sdk = () => import("@netlify/identity");
const AccountContext = createContext<WebsiteAccount | null>(null);
export function useEditorAccount() {
  return useContext(AccountContext);
}

// This marker only toggles the protected demo UI. Never send it to Identity or an API.
const previewKey = workspaceKey + "-signed-in";
function previewHost() {
  if (sharedEditing) return false;
  const deploy = process.env.LAB_DEPLOY;
  return deploy === "local"
    ? ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    : !!deploy &&
        ["react-refactor", deploy].some(
          (id) => location.hostname === id + "--off-route-presents.netlify.app",
        );
}
function previewActive() {
  try {
    return previewHost() && sessionStorage.getItem(previewKey) === "yes";
  } catch {
    return false;
  }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [simulated, setSimulated] = useState(false);
  const [upload, setUpload] = useState(false);
  const [role, setRole] = useState<WebsiteAccount["role"]>(null);
  const [name, setName] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const revision = useRef(0);
  useEffect(() => {
    const target = accountLandingTarget(location.href);
    if (target) {
      location.replace(target);
      return;
    }
    if (previewHost()) {
      const syncPreview = () => setSimulated(previewActive());
      syncPreview();
      window.addEventListener("pageshow", syncPreview);
      return () => window.removeEventListener("pageshow", syncPreview);
    }
    if (busy) return;
    let expiry: ReturnType<typeof setTimeout>;
    function clear() {
      revision.current++;
      clearTimeout(expiry);
      setName("");
      setRole(null);
      setUpload(false);
    }
    async function sync() {
      const rev = ++revision.current;
      if (!document.cookie.includes("nf_jwt=")) {
        clear();
        return;
      }
      try {
        const user = await (await sdk()).getUser();
        if (!user?.id) throw Error();
        const response = await fetch("/api/account", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) throw Error();
        const verified = await response.json();
        if (verified.id !== user.id || verified.expiresAt <= Date.now())
          throw Error();
        if (rev !== revision.current) return;
        setName(user.name || user.email || "Account");
        setRole(verified.role);
        setUpload(verified.upload === true);
        clearTimeout(expiry);
        expiry = setTimeout(
          sync,
          Math.min(2147483647, Math.max(1000, verified.expiresAt - Date.now())),
        );
      } catch {
        if (rev === revision.current)
          window.dispatchEvent(new Event("website-session-ended"));
      }
    }
    window.addEventListener("website-session-ended", clear);
    const channel =
      typeof BroadcastChannel === "function"
        ? new BroadcastChannel("off-route-session")
        : null;
    if (channel)
      channel.onmessage = () =>
        window.dispatchEvent(new Event("website-session-ended"));
    const events = ["pageshow", "focus", "storage"];
    for (const event of events) window.addEventListener(event, sync);
    sync();
    let dispose: (() => void) | undefined,
      alive = true;
    if (document.cookie.includes("nf_jwt="))
      sdk().then((s) => {
        if (alive)
          dispose = s.onAuthChange((event) => {
            if (event === "logout") {
              window.dispatchEvent(new Event("website-session-ended"));
              revision.current++;
              setName("");
            } else sync();
          });
      });
    return () => {
      alive = false;
      clearTimeout(expiry);
      channel?.close();
      window.removeEventListener("website-session-ended", clear);
      revision.current++;
      dispose?.();
      for (const event of events) window.removeEventListener(event, sync);
    };
  }, [busy]);
  async function logout() {
    setBusy(true);
    setStatus("");
    try {
      if (simulated) {
        sessionStorage.removeItem(previewKey);
        setSimulated(false);
      } else {
        await (await sdk()).logout();
        if (typeof BroadcastChannel === "function") {
          const channel = new BroadcastChannel("off-route-session");
          channel.postMessage("logout");
          channel.close();
        }
      }
      window.dispatchEvent(new Event("website-session-ended"));
      setName("");
      setRole(null);
      setUpload(false);
      document
        .querySelector<HTMLElement>('nav a[href="/"]')
        ?.focus({ preventScroll: true });
    } catch {
      setStatus("Sign out did not finish. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const account =
    name || simulated
      ? {
          name: simulated ? profiles.admin.name : name,
          simulated,
          role,
          upload,
          status,
          busy,
          logout,
          dismiss: () => setStatus(""),
        }
      : null;
  return (
    <AccountContext.Provider value={account}>
      {children}
    </AccountContext.Provider>
  );
}
export function Account({ reset = false }: { reset?: boolean }) {
  const account = useEditorAccount();
  const [demo, setDemo] = useState(false);
  const [allowed, setAllowed] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, say] = useState(""),
    [feedback, tell] = useState("");
  const [mode, setMode] = useState<"invite" | "recovery" | null>(null);
  const callback =
    useRef<Awaited<ReturnType<typeof processAccountCallback>>>(null);
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    if (location.hash === "#forgot-password")
      document.querySelector("details")?.setAttribute("open", "");
    if (!reset && previewHost()) {
      setDemo(true);
      say(
        "Try the account toolbar and editing tools in this tab. This preview uses a simulated account. No password is needed and live uploads are disabled.",
      );
      return;
    }
    if (!allowedAccountPage(location.href)) {
      say(
        "Preview only. Website account changes and sign-in are disabled here.",
      );
      return;
    }
    setAllowed(true);
    async function start() {
      if (!location.hash || location.hash === "#forgot-password") {
        if (reset) say("Open your recovery link to choose a new password.");
        return;
      }
      const result = await processAccountCallback(await sdk(), location.href);
      callback.current = result;
      if (result?.type === "invite" && result.token) setMode("invite");
      else if (result?.type === "recovery" && result.user) setMode("recovery");
      else if (result?.user) location.replace("/");
      else if (reset)
        say("Open a fresh recovery link to choose a new password.");
    }
    start().catch(() =>
      say(
        "The account link could not be verified. Open a fresh recovery or invitation link.",
      ),
    );
  }, [reset]);
  function submit(action: "signin" | "recovery" | "password") {
    return async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy || !allowed || !allowedAccountPage(location.href)) return;
      const form = e.currentTarget,
        data = new FormData(form),
        password = String(data.get("password")),
        email = String(data.get("email")).trim();
      setBusy(true);
      try {
        const client = await sdk();
        if (action === "signin") {
          await client.login(email, password);
          form.reset();
          const session = await fetch("/api/account", { cache: "no-store" });
          if (!session.ok) throw Error("Account verification failed");
          location.replace((await session.json()).upload ? "/" : "/sign-in/");
        } else if (action === "recovery") {
          await requestAccountRecovery(client, email, location.href);
          tell(
            "If this account exists, a recovery email was requested. Check your inbox and the instructions below; allow 15 minutes before another request.",
          );
        } else {
          if (password !== data.get("passwordConfirm")) {
            say("Those passwords do not match. Please try again.");
            return;
          }
          await completeAccountPassword(client, callback.current, password);
          form.reset();
          callback.current = null;
          setMode(null);
          say("Your password has been saved. You can now sign in.");
        }
      } catch (error) {
        (action === "recovery" ? tell : say)(
          accountFailureMessage(error, action),
        );
      } finally {
        setBusy(false);
      }
    };
  }
  const disabled = !allowed || busy;
  return (
    <main id="main">
      <section className="paper block upload-workspace">
        <div className="wrap" data-account-page={reset ? "reset" : "signin"}>
          <div className="upload-tools">
            <h1>{reset ? "Reset Password" : "Sign In"}</h1>
          </div>
          <p
            className="account-notice"
            id="upload-notice"
            role="status"
            aria-live="polite"
          >
            {notice}
          </p>
          {demo && (
            <button
              type="button"
              className="button"
              onClick={() => {
                if (!previewHost()) return;
                try {
                  sessionStorage.setItem(previewKey, "yes");
                  location.replace("/");
                } catch {
                  say("Allow session storage in this tab to try the preview.");
                }
              }}
            >
              Sign in to preview
            </button>
          )}
          {!reset &&
            !mode &&
            account &&
            !account.simulated &&
            !account.upload && (
              <div>
                <p>This account does not have website management access.</p>
                <button
                  className="button"
                  type="button"
                  disabled={account.busy}
                  onClick={account.logout}
                >
                  Log out
                </button>
                <p role="status">{account.status}</p>
              </div>
            )}
          {!demo && !mode && !reset && (!account || account.upload) && (
            <>
              <form
                method="post"
                id="upload-signin"
                className="upload-auth"
                onSubmit={submit("signin")}
              >
                <label>
                  Email
                  <input
                    disabled={disabled}
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    disabled={disabled}
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button disabled={disabled} className="button" type="submit">
                  Sign in
                </button>
              </form>
              <details className="upload-auth" id="upload-recovery-help">
                <summary id="forgot-password">Forgot password?</summary>
                <form
                  method="post"
                  id="upload-recovery"
                  onSubmit={submit("recovery")}
                >
                  <label>
                    Account email
                    <input
                      disabled={disabled}
                      name="email"
                      type="email"
                      autoComplete="username"
                      required
                    />
                  </label>
                  <button className="button" disabled={disabled} type="submit">
                    Send reset email
                  </button>
                  <p id="upload-recovery-status" role="status">
                    {feedback}
                  </p>
                </form>
                <p className="upload-hint">
                  Open the fresh recovery link in your email to choose a new
                  password. Recovery emails are limited to one every 15 minutes.
                  Do not share the link or token.
                </p>
              </details>
            </>
          )}
          {!mode && reset && (
            <p id="reset-request-link">
              <a href="/sign-in/#forgot-password">
                Request a fresh recovery link
              </a>
            </p>
          )}
          {mode && (
            <form
              method="post"
              id="upload-invite"
              className="upload-auth"
              onSubmit={submit("password")}
            >
              <h2>
                {mode === "invite"
                  ? "Make yourself at home"
                  : "Choose a new password"}
              </h2>
              <p>
                {mode === "invite"
                  ? "Choose a password to accept your invitation."
                  : "Save your new password before returning to sign in."}
              </p>
              <label>
                New password
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  name="passwordConfirm"
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
              <button className="button" disabled={disabled} type="submit">
                {mode === "invite" ? "Accept invitation" : "Save new password"}
              </button>
            </form>
          )}
          {reset && (
            <p>
              <a href="/sign-in/">Back to sign in</a>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
