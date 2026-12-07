import {
  processAccountCallback,
  requestAccountRecovery,
  completeAccountPassword,
  accountFailureMessage,
} from "./media-upload-account.mjs";
import {
  login,
  handleAuthCallback,
  acceptInvite,
  updateUser,
  requestPasswordRecovery,
} from "@netlify/identity";
const accountSDK = {
  handleAuthCallback,
  acceptInvite,
  updateUser,
  requestPasswordRecovery,
};
if (document.querySelector("[data-account-page]")) {
  let callback;
  const say = (text) => {
    document.querySelector("#upload-notice").textContent = text;
  };
  document
    .querySelector("#upload-signin")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = form.querySelector("button");
      button.disabled = true;
      try {
        await login(
          form.elements.email.value.trim(),
          form.elements.password.value,
        );
        form.elements.password.value = "";
        location.replace("/media-upload/");
      } catch (error) {
        say(accountFailureMessage(error, "signin"));
      } finally {
        button.disabled = false;
      }
    });
  document
    .querySelector("#upload-invite")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = form.querySelector("button");
      button.disabled = true;
      try {
        if (
          form.elements.password.value !== form.elements.passwordConfirm.value
        ) {
          say("Those passwords do not match. Please try again.");
          button.disabled = false;
          return;
        }
        await completeAccountPassword(
          accountSDK,
          callback,
          form.elements.password.value,
        );
        form.elements.password.value = "";
        form.elements.passwordConfirm.value = "";
        callback = null;
        say("Your password has been saved. You can now sign in.");
        form.hidden = true;
        const signin = document.querySelector("#upload-signin");
        if (signin) signin.hidden = false;
      } catch (error) {
        say(accountFailureMessage(error, "password"));
      } finally {
        button.disabled = false;
      }
    });
  document
    .querySelector("#upload-recovery")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = form.querySelector("button"),
        status = document.querySelector("#upload-recovery-status");
      button.disabled = true;
      try {
        await requestAccountRecovery(
          accountSDK,
          form.elements.email.value,
          location.href,
        );
        status.textContent =
          "If this account exists, a recovery email was requested. Check your inbox and the instructions below; allow 15 minutes before another request.";
      } catch (error) {
        status.textContent = accountFailureMessage(error, "recovery");
      } finally {
        button.disabled = false;
      }
    });

  async function boot() {
    if (location.hash === "#forgot-password") {
      const help = document.querySelector("#upload-recovery-help");
      if (help) help.open = true;
    }
    try {
      callback = location.hash ? await processAccountCallback(accountSDK, location.href) : null;
      if (
        (callback?.type === "invite" && callback.token) ||
        (callback?.type === "recovery" && callback.user)
      ) {
        const form = document.querySelector("#upload-invite");
        for (const id of ["#upload-signin", "#upload-recovery-help", "#reset-request-link"]) {
          const element = document.querySelector(id);
          if (element) element.hidden = true;
        }
        form.hidden = false;
        if (callback.type === "recovery") {
          form.querySelector("h2").textContent = "Choose a new password";
          form.querySelector("p").textContent =
            "Save your new password before returning to sign in.";
          form.querySelector("button").textContent = "Save new password";
        }
      } else if (callback?.user) location.replace("/media-upload/");
      else if (document.querySelector("#reset-request-link")) say("Open a fresh recovery link to choose a new password. If you need one, request it from sign in.");
    } catch {
      say(
        "The account link could not be verified. Open a fresh recovery or invitation link.",
      );
    }
  }
  boot();
}
