const tiles = Array.from(document.querySelectorAll(".gallery-open"));
const dialog = document.createElement("dialog");
dialog.className = "gallery-viewer";
dialog.setAttribute("aria-label", "Gallery viewer");
dialog.innerHTML = `
  <div class="gallery-toolbar">
    <button type="button" data-prev aria-label="Previous item">←</button>
    <span role="status" class="gallery-count"></span>
    <button type="button" data-next aria-label="Next item">→</button>
    <button type="button" class="gallery-close" autofocus aria-label="Close gallery">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
  </div>
  <div class="gallery-viewer-layout">
    <div class="gallery-visual">
      <div class="gallery-stage"></div>
      <p class="gallery-caption" aria-live="polite"></p>
      <p class="gallery-credit" hidden></p>
    </div>
    <aside class="gallery-related" aria-label="Related media" hidden>
      <h2>Related</h2><div class="gallery-related-links"></div>
    </aside>
  </div>`;
document.body.append(dialog);
const stage = dialog.querySelector(".gallery-stage");
const panel = dialog.querySelector(".gallery-related");
const related = dialog.querySelector(".gallery-related-links");
const credit = dialog.querySelector(".gallery-credit");
const caption = dialog.querySelector(".gallery-caption");
const previous = dialog.querySelector("[data-prev]");
const next = dialog.querySelector("[data-next]");
previous.hidden = next.hidden = tiles.length < 2;
let current = 0;

function display(index) {
  current = (index + tiles.length) % tiles.length;
  const tile = tiles[current];
  const { video, image } = tile.dataset;
  const name = tile.getAttribute("aria-label").replace(/^Open /, "");
  const media = document.createElement(video ? "iframe" : "img");
  if (video) {
    media.title = name;
    media.allow = "fullscreen";
    media.allowFullscreen = true;
  } else {
    media.alt = name;
    media.addEventListener("error", () => {
      if (stage.contains(media))
        stage.textContent = "This photo couldn’t load. Please try again.";
    });
  }
  media.src = video || image;
  stage.replaceChildren(media);
  caption.textContent = name;
  credit.textContent = tile.dataset.credit || "";
  credit.hidden = !credit.textContent;
  dialog.querySelector(".gallery-count").textContent =
    `${current + 1} / ${tiles.length}`;
  const template = tile
    .closest("figure")
    .querySelector(".gallery-related-template");
  if (related.contains(document.activeElement)) next.focus();
  related.replaceChildren(
    ...(template ? [template.content.cloneNode(true)] : []),
  );
  panel.hidden = !template;
  dialog.classList.toggle("has-related", Boolean(template));
  dialog.scrollTop = 0;
}

tiles.forEach((tile, index) =>
  tile.addEventListener("click", () => {
    display(index);
    dialog.showModal();
  }),
);
previous.addEventListener("click", () => display(current - 1));
next.addEventListener("click", () => display(current + 1));
dialog
  .querySelector(".gallery-close")
  .addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  // A queued close event can arrive after another tile has opened.
  if (dialog.open) return;
  stage.replaceChildren();
  related.replaceChildren();
});
dialog.addEventListener("click", (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    dialog.close();
});
dialog.addEventListener("keydown", (event) => {
  if (tiles.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key))
    return;
  event.preventDefault();
  display(current + (event.key === "ArrowRight" ? 1 : -1));
});
