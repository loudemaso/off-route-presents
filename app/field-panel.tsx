"use client";
import { usePicture } from "./content/image";
import { useRef, useState, useLayoutEffect } from "react";
import {
  fields,
  pictureLimit,
  validDestination,
  type Key,
  type LinkValue,
  type PictureValue,
} from "./fields";

// Re-encode on device before saving. Original files and EXIF data never
// enter the preview. Keep uploads small before sending them to object storage.
async function resize(file: File, transparent: boolean) {
  if (
    !/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type) ||
    file.size > 25 * 1024 * 1024
  )
    throw Error("Choose a photo under 25 MB. JPEG, PNG and WebP work best.");
  const img = new Image();
  const objectURL = URL.createObjectURL(file);
  try {
    img.src = objectURL;
    await img.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    for (const size of [1440, 1120, 896, 704, 512, 384, 256]) {
      const scale = Math.min(
        1,
        size / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL("image/webp", 0.85);
      if (!transparent && data.startsWith("data:image/png"))
        data = canvas.toDataURL("image/jpeg", 0.84);
      if (data.startsWith("data:image/") && data.length < pictureLimit - 2000)
        return data;
    }
  } finally {
    URL.revokeObjectURL(objectURL);
  }
  throw Error("Try a smaller photo.");
}

type Options = {
  field: Key;
  hiddenField: boolean;
  originalValue: string;
  draft: string;
  change: (next: string) => void;
  working: (value: boolean) => void;
  busy: boolean;
};
function Picture({
  originalValue,
  field,
  draft,
  change,
  working,
  busy,
}: Options) {
  const original: PictureValue = JSON.parse(originalValue);
  const value: PictureValue = JSON.parse(draft);
  const preview = usePicture(field, value.src);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const spec = fields[field];
  async function load(file: File) {
    working(true);
    setError("");
    try {
      const src = await resize(file, !!spec.transparent);
      change(JSON.stringify({ ...value, src, credit: "" }));
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Couldn’t open this image. Try JPEG or PNG.",
      );
    } finally {
      working(false);
    }
  }
  return (
    <>
      <div className="photo-row">
        <img alt="" src={preview} />
        <input
          type="file"
          hidden
          ref={picker}
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          aria-label="Photo file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {spec.uploadLabel ?? "Choose photo"}
        </button>
        {value.src !== original.src && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError("");
              change(originalValue);
            }}
          >
            Original
          </button>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      <label>
        Alt text
        <input
          type="text"
          value={value.alt}
          maxLength={240}
          placeholder="Describe the image"
          onChange={(e) =>
            change(JSON.stringify({ ...value, alt: e.target.value }))
          }
        />
      </label>
      {spec.credit && (
        <label>
          Photo credit (optional)
          <input
            type="text"
            value={value.credit}
            maxLength={120}
            onChange={(e) =>
              change(JSON.stringify({ ...value, credit: e.target.value }))
            }
          />
        </label>
      )}
    </>
  );
}
export function FieldPanel(props: Options) {
  const { field, draft, change, busy } = props;
  const spec = fields[field];
  // Leave the selected object visible above the panel, even near the footer.
  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>(
      ".lab-field.editing[data-panel] > .target, .lab-field.editing .native-copy",
    );
    const panel = document.querySelector<HTMLElement>(".field-panel");
    if (!target || !panel) return;
    function reveal() {
      const bounds = target!.getBoundingClientRect();
      const bottom = panel!.getBoundingClientRect().top - 24;
      const top = Math.max(14, window.visualViewport?.offsetTop ?? 0);
      if (bounds.bottom > bottom && bounds.top > top) {
        window.scrollBy({
          top: Math.min(bounds.bottom - bottom, bounds.top - top),
          behavior: "instant",
        });
      }
    }
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(panel);
    return () => resize.disconnect();
  }, [field]);
  if (spec.kind === "plain" || spec.kind === "rich") return null;
  let content;
  if (spec.kind === "picture") content = <Picture {...props} />;
  else if (spec.kind === "link") {
    const value: LinkValue = JSON.parse(draft);
    const invalid = !validDestination(value.url);
    content = (
      <>
        {props.hiddenField && (
          <label>
            Display text
            <input
              autoFocus
              value={value.text}
              maxLength={160}
              onChange={(e) =>
                change(JSON.stringify({ ...value, text: e.target.value }))
              }
            />
          </label>
        )}
        <label>
          URL
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={2048}
            value={value.url}
            aria-invalid={invalid}
            onChange={(e) =>
              change(JSON.stringify({ ...value, url: e.target.value }))
            }
          />
        </label>
        {invalid && (
          <small role="alert">
            Use https://, mailto:, tel:, a site path or an anchor.
          </small>
        )}
      </>
    );
  } else {
    const shared = spec.shared;
    content = (
      <label>
        {shared ? "Shared text" : "Text"}
        {spec.max > 200 ? (
          <textarea
            autoFocus
            rows={3}
            value={draft}
            maxLength={spec.max}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <input
            autoFocus
            value={draft}
            maxLength={spec.max}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </label>
    );
  }
  return (
    <fieldset
      className="field-panel"
      aria-label={"Edit " + field}
      disabled={busy}
    >
      {content}
    </fieldset>
  );
}
