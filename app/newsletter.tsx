"use client";
import { useState } from "react";
// Never register a Netlify form or collect addresses on this branch.
export default function Newsletter() {
  const [done, setDone] = useState(false);
  return (
    <div className="newsletter-form">
      {!done ? (
        <div className="newsletter-fields">
          <label htmlFor="newsletter-email">Email address</label>
          <div className="newsletter-controls">
            <input
              id="newsletter-email"
              type="email"
              autoComplete="off"
              placeholder="Preview only"
              required
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.currentTarget.reportValidity())
                  setDone(true);
              }}
            />
            <button
              className="button"
              type="button"
              onClick={() => {
                if (
                  (
                    document.getElementById(
                      "newsletter-email",
                    ) as HTMLInputElement
                  ).reportValidity()
                )
                  setDone(true);
              }}
            >
              Sign up
            </button>
          </div>
        </div>
      ) : null}
      <p
        role="status"
        className={"newsletter-status" + (done ? " is-success" : "")}
      >
        {done && (
          <>
            <span className="newsletter-check" aria-hidden="true">
              ✓
            </span>
            Preview only. No address was submitted.
          </>
        )}
      </p>
    </div>
  );
}
