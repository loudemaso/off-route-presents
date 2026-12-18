"use client";
import { Editable, useField } from "./field-slot";
import { useState } from "react";
// Never register a Netlify form or collect addresses on this branch.
export default function Newsletter() {
  const [done, setDone] = useState(false);
  const { editing, value: placeholder } = useField(
    "homepage.newsletter.placeholder",
  );
  const label = useField("homepage.newsletter.label").value;
  const submit = useField("homepage.newsletter.submit").value;
  return (
    <div className="newsletter-form">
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
              autoComplete="off"
              placeholder={placeholder}
              hidden={editing}
              required
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.currentTarget.reportValidity())
                  setDone(true);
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
                {submit}
              </button>
            )}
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
            <Editable field="homepage.newsletter.success" />
          </>
        )}
      </p>
    </div>
  );
}
