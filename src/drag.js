// Dragging conversations from the list to a folder on the left side.
const DRAG_TYPE = "application/x-nitido"; // of our own, so that no other program takes the text
const OPEN_AFTER = 600;
let dragged = [];
// Takes the selected conversations, or only this one when it is not among them.
function startDrag(e, c) {
  dragged = state.checked.has(c.id) ? visible().filter(x => state.checked.has(x.id)) : [c];
  e.dataTransfer.setData(DRAG_TYPE, "");
  e.dataTransfer.effectAllowed = "move";
  const label = dragged.length > 1 ? `${dragged.length} ${T.selected}` : c.subject || T.noSubject;
  const card = $("div", { class: "drag-card" }, icon("move"), $("span", {}, label));
  document.body.append(card);
  e.dataTransfer.setDragImage(card, -12, -12);
  setTimeout(() => card.remove());
}
const isDragging = e => e.dataTransfer.types.includes(DRAG_TYPE);
function acceptDrop(el, folder) {
  const canDrop = e => isDragging(e) && movable(dragged, folder).length > 0;
  el.addEventListener("dragover", e => {
    if (!canDrop(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    el.classList.add("drop");
  });
  el.addEventListener("dragleave", () => el.classList.remove("drop"));
  el.addEventListener("drop", e => {
    el.classList.remove("drop");
    if (!canDrop(e)) return;
    e.preventDefault();
    act.move(dragged, folder);
  });
}
// A closed account opens when something is held over its name.
function openOnDrag(el, open) {
  let timer;
  el.addEventListener("dragenter", e => {
    clearTimeout(timer);
    if (isDragging(e)) timer = setTimeout(open, OPEN_AFTER);
  });
  for (const type of ["dragleave", "drop"])
    el.addEventListener(type, e => {
      if (!el.contains(e.relatedTarget)) clearTimeout(timer);
    });
}
