const dialog = document.createElement("dialog");
dialog.className = "gallery-viewer";
dialog.setAttribute("aria-label", "Gallery viewer");
dialog.innerHTML =
  '<button class="gallery-close" type="button" aria-label="Close gallery"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="gallery-viewer-layout"><div class="gallery-visual"><div class="gallery-stage"></div><p class="gallery-credit" hidden></p></div><aside class="gallery-related" aria-label="Related media" hidden><h2>Related</h2><div class="gallery-related-links"></div></aside></div>';
document.body.append(dialog);
let active;
function closeGallery() {
  dialog.close();
  dialog.querySelector(".gallery-stage").replaceChildren();
  dialog.querySelector(".gallery-related-links").replaceChildren();
  active?.focus();
}
dialog.querySelector("button").addEventListener("click", closeGallery);
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) closeGallery();
});

dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeGallery();
});
document.querySelectorAll(".gallery-open").forEach((button) =>
  button.addEventListener("click", () => {
    active = button;
    const video = button.dataset.video;
    const media = document.createElement(video ? "iframe" : "img");
    media.src = video || button.dataset.image;
    if (video) {
      media.title = button.getAttribute("aria-label");
      media.allow = "fullscreen";
      media.allowFullscreen = true;
    } else media.alt = button.querySelector("img")?.alt || "";
    dialog.querySelector(".gallery-stage").replaceChildren(media);
    const credit = dialog.querySelector(".gallery-credit");
    credit.textContent = button.dataset.credit || "";
    credit.hidden = !credit.textContent;
    const template = button.closest("figure").querySelector(".gallery-related-template");
    const panel = dialog.querySelector(".gallery-related");
    dialog.querySelector(".gallery-related-links").replaceChildren(...(template ? [template.content.cloneNode(true)] : []));
    panel.hidden = !template;
    dialog.classList.toggle("has-related", Boolean(template));
    dialog.showModal();
  }),
);
dialog.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  const buttons = [...document.querySelectorAll(".gallery-open")].filter(
    button => !button.closest("details:not([open])"),
  );
  const current = buttons.indexOf(active);
  const next =
    (current + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) %
    buttons.length;
  event.preventDefault();
  dialog.close();
  buttons[next]?.click();
});
