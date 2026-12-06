const dialog = document.createElement("dialog");
dialog.className = "gallery-viewer";
dialog.setAttribute("aria-label", "Gallery viewer");
dialog.innerHTML =
  '<button class="gallery-close" aria-label="Close gallery">Close ×</button><div class="gallery-stage"></div><p class="gallery-credit" hidden></p>';
document.body.append(dialog);
let active;
function closeGallery() {
  dialog.close();
  dialog.querySelector(".gallery-stage").replaceChildren();
  active?.focus();
}
dialog.querySelector("button").addEventListener("click", closeGallery);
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
