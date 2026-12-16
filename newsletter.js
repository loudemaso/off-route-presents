(() => {
  const form = document.querySelector("[data-newsletter-signup]");
  if (!form) return;
  const button = form.querySelector("button[type=submit]");
  const fields = form.querySelector(".newsletter-fields");
  const status = form.querySelector(".newsletter-status");
  const message = form.querySelector("[data-newsletter-message]");
  const check = form.querySelector(".newsletter-check");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled || fields.hidden) return;
    button.disabled = true;
    button.textContent = "Signing up…";
    status.classList.remove("is-error");
    message.textContent = "";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!response.ok) throw new Error("Form submission failed");
      fields.hidden = true;
      check.hidden = false;
      status.classList.add("is-success");
      message.textContent = "You’re on the list!";
    } catch {
      status.classList.add("is-error");
      message.textContent = "Couldn’t sign you up. Please try again.";
    } finally {
      button.disabled = false;
      button.textContent = "Sign up";
    }
  });
})();
