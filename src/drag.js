// Dragging conversations from the list to a folder on the left side, and folders to arrange them.
const DRAG_TYPE = "application/x-nitido"; // of our own, so that no other program takes the text
const FOLDER_TYPE = "application/x-nitido-folder";
const OPEN_AFTER = 600;
let dragged = [];
let draggedFolder;
// What is dragged shows its name next to the pointer.
function carry(e, type, label) {
  e.dataTransfer.setData(type, "");
  e.dataTransfer.effectAllowed = "move";
  const card = $("div", { class: "drag-card" }, icon("move"), $("span", {}, label));
  document.body.append(card);
  e.dataTransfer.setDragImage(card, -12, -12);
  setTimeout(() => card.remove());
}
// Takes the selected conversations, or only this one when it is not among them.
function startDrag(e, c) {
  dragged = state.checked.has(c.id) ? visible().filter(x => state.checked.has(x.id)) : [c];
  carry(e, DRAG_TYPE, dragged.length > 1 ? `${dragged.length} ${T.selected}` : c.subject || T.noSubject);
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
// A folder goes before or after another one of the same parent, and takes its own folders along.
function arrange(el, folder, folders) {
  const spot = e => {
    if (!e.dataTransfer.types.includes(FOLDER_TYPE)) return null;
    let target = folder;
    while (target && target.parent !== draggedFolder.parent) target = folders.find(f => f.id === target.parent);
    if (!target || target.id === draggedFolder.id) return null;
    const { top, height } = el.getBoundingClientRect();
    return { target, before: target === folder && e.clientY < top + height / 2 };
  };
  const mark = at => {
    el.classList.toggle("before", !!at?.before);
    el.classList.toggle("after", !!at && !at.before);
  };
  el.draggable = true;
  el.addEventListener("dragstart", e => {
    draggedFolder = folder;
    carry(e, FOLDER_TYPE, folderName(folder));
  });
  el.addEventListener("dragover", e => {
    const at = spot(e);
    mark(at);
    if (at) e.preventDefault();
  });
  el.addEventListener("dragleave", () => mark(null));
  el.addEventListener("drop", e => {
    const at = spot(e);
    mark(null);
    if (!at) return;
    e.preventDefault();
    state.prefs.folderOrder[draggedFolder.parent] = orderWith(folders, draggedFolder, at.target, at.before);
    savePrefs();
    renderNav();
  });
}
