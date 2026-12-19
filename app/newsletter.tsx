"use client";
import { Editable, useField } from "./field-slot";
import { useState } from "react";
import { environment } from "./environment";
const { newsletter } = environment;
export default function Newsletter() {
  const [busy, pending] = useState(false);
  const [error, fail] = useState("");
  const [done, setDone] = useState(false);
  const { editing, value: placeholder } = useField(
    "homepage.newsletter.placeholder",
  );
  const label = useField("homepage.newsletter.label").value;
  const buttonLabel = useField("homepage.newsletter.submit").value;
  async function submit() {
    if (busy || editing) return;
    const email = document.getElementById(
      "newsletter-email",
    ) as HTMLInputElement;
    if (!email.reportValidity()) return;
    pending(true);
    fail("");
    try {
      const response = await fetch(newsletter.path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          "form-name": newsletter.name,
          email: email.value.trim(),
          "bot-field": (
            document.getElementById("bot-field") as HTMLInputElement
          ).value,
        }),
      });
      if (!response.ok) throw Error();
      setDone(true);
    } catch {
      fail("We couldn’t sign you up. Please try again.");
    } finally {
      pending(false);
    }
  }
  return (
    <div className="newsletter-form">
      <input
        hidden
        tabIndex={-1}
        autoComplete="off"
        name="bot-field"
        id="bot-field"
      />
      {newsletter.notice && <small>{newsletter.notice}</small>}
      {!done ? (
        <div className="newsletter-fields">
          {editing ? (
            <Editable
              field="homepage.newsletter.label"
              className="newsletter-label"
            />
          ) : (
            <label htmlFor="newsletter-email">{label}</label>
          )}
          <div className="newsletter-controls">
            <input
              id="newsletter-email"
              type="email"
              autoComplete="email"
              name="email"
              placeholder={placeholder}
              hidden={editing}
              required
              onKeyDown={(e) => {
                if (e.key === "Enter") void submit();
              }}
            />
            {editing ? (
              <>
                <Editable
                  field="homepage.newsletter.placeholder"
                  className="preview-placeholder"
                />
                <Editable
                  field="homepage.newsletter.submit"
                  className="button"
                />
              </>
            ) : (
              <button
                className="button"
                type="button"
                onClick={submit}
                disabled={busy}
              >
                {buttonLabel}
              </button>
            )}
          </div>
        </div>
      ) : null}
      <p
        role="status"
        className={"newsletter-status" + (done ? " is-success" : "")}
      >
        {error}
        {done && (
          <>
            <span className="newsletter-check" aria-hidden="true">
              ✓
            </span>
            <Editable field="homepage.newsletter.success" />
          </>
        )}
      </p>
    </div>
  );
}
