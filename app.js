const STORAGE_KEY = "subscription-tracker-v1";
const TAG_STORAGE_KEY = "subscription-tracker-tags-v1";
const DEFAULT_TAG_COLOR = "#4f46e5";

const seedData = [
  { id: crypto.randomUUID(), name:"Netflix", icon:"🎬", price:22.99, cycle:"monthly", nextPayment:addDays(8), lastUsed:addDays(-47) },
  { id: crypto.randomUUID(), name:"Spotify", icon:"🎵", price:17.99, cycle:"monthly", nextPayment:addDays(4), lastUsed:addDays(-2) },
  { id: crypto.randomUUID(), name:"ChatGPT", icon:"🤖", price:30, cycle:"monthly", nextPayment:addDays(17), lastUsed:addDays(-1) },
  { id: crypto.randomUUID(), name:"iCloud", icon:"☁️", price:16.98, cycle:"monthly", nextPayment:addDays(23), lastUsed:addDays(-3) }
];

let subscriptions = loadData();
let editingId = null;
let activeTag = "all";
let selectedTagNames = [];
let tagDefinitions = loadTagDefinitions();
let editingTagName = null;

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat("en-NZ", { style:"currency", currency:"NZD" }).format(n);

function localDateString(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}
function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate()+days);
  return localDateString(d);
}
function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return seedData;
  try { return JSON.parse(saved); } catch { return seedData; }
}
function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
}
function loadTagDefinitions() {
  try {
    const saved = JSON.parse(localStorage.getItem(TAG_STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(tag => tag?.name && tag?.color) : [];
  } catch { return []; }
}
function saveTagDefinitions() {
  localStorage.setItem(TAG_STORAGE_KEY, JSON.stringify(tagDefinitions));
}
function cycleMonthlyCost(item) {
  if (item.cycle === "yearly") return item.price / 12;
  if (item.cycle === "weekly") return item.price * 52 / 12;
  if (item.cycle === "custom") return item.price * 52 / (12 * customIntervalWeeks(item));
  return item.price;
}
function customIntervalWeeks(item) {
  return Math.max(1, Number(item.intervalWeeks) || 1);
}
function cycleLabel(item) {
  if (item.cycle === "monthly") return "/ month";
  if (item.cycle === "yearly") return "/ year";
  if (item.cycle === "weekly") return "/ week";
  if (item.cycle === "custom") {
    const weeks = customIntervalWeeks(item);
    return `/ ${weeks} week${weeks === 1 ? "" : "s"}`;
  }
  return "";
}
function daysSince(dateString) {
  const start = new Date(`${dateString}T00:00:00`);
  const now = new Date();
  return Math.floor((now - start) / 86400000);
}
function formatDate(dateString) {
  return new Intl.DateTimeFormat("en-NZ", { day:"numeric", month:"short", year:"numeric" })
    .format(new Date(`${dateString}T00:00:00`));
}
function daysUntil(dateString) {
  const now = new Date();
  const target = new Date(`${dateString}T00:00:00`);
  now.setHours(0,0,0,0);
  return Math.ceil((target-now)/86400000);
}
function usageStatus(item) {
  const days = daysSince(item.lastUsed);
  if (days >= 60) return { label:`Rarely used · ${days}d ago`, cls:"danger" };
  if (days >= 30) return { label:`Low use · ${days}d ago`, cls:"warn" };
  return { label:`Used ${days}d ago`, cls:"good" };
}

function render() {
  renderTagFilter();
  const visibleSubscriptions = filteredSubscriptions();
  const monthly = visibleSubscriptions.reduce((sum,s) => sum + cycleMonthlyCost(s), 0);
  const yearly = monthly * 12;
  const savings = visibleSubscriptions
    .filter(s => daysSince(s.lastUsed) >= 30)
    .reduce((sum,s) => sum + cycleMonthlyCost(s), 0);

  $("monthlyTotal").textContent = money(monthly);
  $("yearlyTotal").textContent = money(yearly);
  $("subscriptionCount").textContent = visibleSubscriptions.length;
  $("savingsTotal").textContent = money(savings);

  const list = $("subscriptionList");
  const empty = $("emptyState");
  if (!subscriptions.length) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
  } else {
    empty.classList.add("hidden");
    list.innerHTML = visibleSubscriptions.length
      ? sortedSubscriptions(visibleSubscriptions).map(subscriptionHTML).join("")
      : `<div class="filtered-empty">No subscriptions match this tag.</div>`;
  }
  renderInsights(visibleSubscriptions);
}

function allTags() {
  const assignedTags = subscriptions.flatMap(s => Array.isArray(s.tags) ? s.tags : []);
  const definedTags = tagDefinitions.map(tag => tag.name);
  return [...new Set([...definedTags, ...assignedTags])].sort((a, b) => a.localeCompare(b));
}
function tagDefinition(name) {
  return tagDefinitions.find(tag => tag.name === name) || { name, color: DEFAULT_TAG_COLOR };
}
function tagHTML(name, className = "tag") {
  const tag = tagDefinition(name);
  return `<span class="${className}" style="--tag-color:${escapeHTML(tag.color)}"><i></i>${escapeHTML(name)}</span>`;
}
function renderTagFilter() {
  const tags = allTags();
  if (activeTag !== "all" && !tags.includes(activeTag)) activeTag = "all";
  $("activeTagLabel").textContent = activeTag === "all" ? "All tags" : activeTag;
  const allOption = `<button class="tag-menu-option ${activeTag === "all" ? "selected" : ""}" type="button" data-select-tag="all"><i style="--tag-color:#718096"></i>All tags</button>`;
  const tagOptions = tags.map(tag => {
    const color = tagDefinition(tag).color;
    return `<div class="tag-menu-row">
      <button class="tag-menu-option ${tag === activeTag ? "selected" : ""}" type="button" data-select-tag="${escapeHTML(tag)}"><i style="--tag-color:${escapeHTML(color)}"></i>${escapeHTML(tag)}</button>
      <button class="tag-edit-btn" type="button" data-edit-tag="${escapeHTML(tag)}" aria-label="Edit ${escapeHTML(tag)}" title="Edit tag">✎</button>
      <button class="tag-delete-btn" type="button" data-delete-tag="${escapeHTML(tag)}" aria-label="Delete ${escapeHTML(tag)}" title="Delete tag">×</button>
    </div>`;
  }).join("");
  $("tagFilterOptions").innerHTML = allOption + tagOptions;
}
function filteredSubscriptions() {
  return activeTag === "all" ? subscriptions : subscriptions.filter(s => (s.tags || []).includes(activeTag));
}
function sortedSubscriptions(items = subscriptions) {
  const mode = $("sortSelect").value;
  return [...items].sort((a,b) => {
    if (mode === "price") return cycleMonthlyCost(b)-cycleMonthlyCost(a);
    if (mode === "name") return a.name.localeCompare(b.name);
    if (mode === "usage") return daysSince(b.lastUsed)-daysSince(a.lastUsed);
    return new Date(a.nextPayment)-new Date(b.nextPayment);
  });
}

function subscriptionHTML(s) {
  const status = usageStatus(s);
  const monthly = cycleMonthlyCost(s);
  const due = daysUntil(s.nextPayment);
  const dueText = due < 0 ? `Overdue by ${Math.abs(due)}d` : due === 0 ? "Due today" : `Due in ${due}d`;
  const cycleText = cycleLabel(s);
  const tags = (s.tags || []).map(tag => tagHTML(tag)).join("");

  return `
    <div class="subscription-row">
      <div class="service-icon">${escapeHTML(s.icon || "💳")}</div>
      <div>
        <div class="service-name">${escapeHTML(s.name)}</div>
        <div class="service-meta">${escapeHTML(dueText)} · ${escapeHTML(formatDate(s.nextPayment))}</div>
        ${tags ? `<div class="tag-list">${tags}</div>` : ""}
      </div>
      <span class="badge ${status.cls}">${escapeHTML(status.label)}</span>
      <div class="price">${money(s.price)}<small>${cycleText}</small></div>
      <div class="row-actions">
        <button class="icon-btn" title="Edit" onclick="editSubscription('${s.id}')">✎</button>
        <button class="icon-btn" title="Delete" onclick="deleteSubscription('${s.id}')">×</button>
      </div>
    </div>
  `;
}

function renderInsights(items = subscriptions) {
  const container = $("insights");
  if (!items.length) {
    container.innerHTML = `<div class="insight"><strong>Start tracking</strong><p>Add a few recurring services and this panel will highlight potential savings and upcoming payments.</p></div>`;
    return;
  }

  const unused = items.filter(s => daysSince(s.lastUsed) >= 30);
  const soon = [...items].sort((a,b)=>daysUntil(a.nextPayment)-daysUntil(b.nextPayment)).slice(0,3);
  const monthlyUnused = unused.reduce((sum,s)=>sum+cycleMonthlyCost(s),0);

  let html = "";
  if (unused.length) {
    html += `<div class="insight saving"><strong>💡 Potential savings</strong><p>${unused.length} subscription${unused.length>1?"s":""} haven't been used for 30+ days. Cancelling them could save about <b>${money(monthlyUnused)}</b> per month.</p></div>`;
  } else {
    html += `<div class="insight saving"><strong>✓ Looking good</strong><p>None of your subscriptions have been unused for 30+ days.</p></div>`;
  }

  html += `<div class="insight"><strong>📅 Upcoming payments</strong><p>${soon.map(s => `${escapeHTML(s.name)} — ${escapeHTML(money(s.price))} in ${Math.max(0,daysUntil(s.nextPayment))}d`).join("<br>")}</p></div>`;

  const mostExpensive = [...items].sort((a,b)=>cycleMonthlyCost(b)-cycleMonthlyCost(a))[0];
  if (mostExpensive) {
    html += `<div class="insight alert"><strong>💸 Biggest monthly cost</strong><p><b>${escapeHTML(mostExpensive.name)}</b> costs about <b>${money(cycleMonthlyCost(mostExpensive))}</b> per month.</p></div>`;
  }

  container.innerHTML = html;
}

function openModal(item=null) {
  editingId = item?.id || null;
  $("modalTitle").textContent = item ? "Edit subscription" : "Add subscription";
  $("editId").value = item?.id || "";
  $("name").value = item?.name || "";
  $("icon").value = item?.icon || "";
  $("price").value = item?.price ?? "";
  $("cycle").value = item?.cycle || "monthly";
  $("intervalWeeks").value = item?.intervalWeeks || 2;
  selectedTagNames = [...(item?.tags || [])];
  renderTagPicker();
  toggleCustomInterval();
  $("nextPayment").value = item?.nextPayment || addDays(30);
  $("lastUsed").value = item?.lastUsed || localDateString(new Date());
  $("modal").classList.remove("hidden");
  $("modal").setAttribute("aria-hidden","false");
  setTimeout(()=>$("name").focus(),50);
}
function toggleCustomInterval() {
  const isCustom = $("cycle").value === "custom";
  $("customIntervalField").classList.toggle("hidden", !isCustom);
  $("intervalWeeks").required = isCustom;
}
function closeModal() {
  $("modal").classList.add("hidden");
  $("modal").setAttribute("aria-hidden","true");
  editingId = null;
  $("tagPickerMenu").classList.add("hidden");
}
function editSubscription(id) {
  const item = subscriptions.find(s=>s.id===id);
  if (item) openModal(item);
}
function deleteSubscription(id) {
  const item = subscriptions.find(s=>s.id===id);
  if (!item) return;
  if (!confirm(`Delete ${item.name} from your tracker?`)) return;
  subscriptions = subscriptions.filter(s=>s.id!==id);
  saveData(); render(); toast("Subscription deleted");
}
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(()=>el.classList.remove("show"),2200);
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
}
function renderTagPicker() {
  const tags = allTags();
  $("selectedTags").innerHTML = selectedTagNames.length
    ? selectedTagNames.map(name => tagHTML(name, "tag selected-tag")).join("")
    : `<span class="field-hint">No tags selected</span>`;
  $("tagPickerBtn").textContent = "Choose or create tags";
  $("tagPickerBtn").disabled = false;
  const tagOptions = tags.map(name => {
    const isSelected = selectedTagNames.includes(name);
    const tag = tagDefinition(name);
    return `<button class="tag-picker-option ${isSelected ? "selected" : ""}" type="button" data-tag="${escapeHTML(name)}"><i style="--tag-color:${escapeHTML(tag.color)}"></i>${escapeHTML(name)}<span>${isSelected ? "✓" : ""}</span></button>`;
  }).join("");
  $("tagPickerMenu").innerHTML = `${tagOptions}
    <button class="add-tag-btn picker-create-btn" type="button" data-show-picker-creator>＋ Create tag</button>
    <div id="tagPickerCreator" class="tag-creator hidden">
      <input id="newPickerTagName" maxlength="24" required placeholder="Tag name" />
      <input id="newPickerTagColor" type="color" value="#4f46e5" aria-label="Tag color" />
      <button class="primary-btn" type="button" data-create-picker-tag>Create</button>
    </div>`;
}
function createTag(name, color) {
  const normalizedName = name.trim();
  if (!normalizedName) return false;
  if (normalizedName.toLocaleLowerCase() === "all" ||
      allTags().some(tag => tag.toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) {
    toast("That tag already exists");
    return false;
  }
  tagDefinitions.push({ name: normalizedName, color });
  saveTagDefinitions();
  return true;
}
function editTag(name) {
  const tag = tagDefinition(name);
  editingTagName = name;
  $("newTagName").value = tag.name;
  $("newTagColor").value = tag.color;
  $("showTagCreatorBtn").textContent = "Cancel edit";
  $("tagCreator").classList.remove("hidden");
  $("newTagName").focus();
}
function resetTagCreator() {
  editingTagName = null;
  $("newTagName").value = "";
  $("newTagColor").value = DEFAULT_TAG_COLOR;
  $("showTagCreatorBtn").textContent = "＋ Add tag";
  $("tagCreator").classList.add("hidden");
}
function updateTag(oldName, newName, color) {
  const normalizedName = newName.trim();
  if (!normalizedName) return false;
  if (normalizedName.toLocaleLowerCase() !== oldName.toLocaleLowerCase() &&
      allTags().some(tag => tag.toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) {
    toast("That tag already exists");
    return false;
  }
  const definition = tagDefinitions.find(tag => tag.name === oldName);
  if (definition) Object.assign(definition, { name: normalizedName, color });
  else tagDefinitions.push({ name: normalizedName, color });
  subscriptions = subscriptions.map(subscription => ({
    ...subscription,
    tags: (subscription.tags || []).map(tag => tag === oldName ? normalizedName : tag)
  }));
  if (activeTag === oldName) activeTag = normalizedName;
  saveTagDefinitions();
  saveData();
  return true;
}
function deleteTag(name) {
  if (!confirm(`Delete the "${name}" tag from all subscriptions?`)) return;
  tagDefinitions = tagDefinitions.filter(tag => tag.name !== name);
  subscriptions = subscriptions.map(subscription => ({
    ...subscription,
    tags: (subscription.tags || []).filter(tag => tag !== name)
  }));
  if (activeTag === name) activeTag = "all";
  saveTagDefinitions();
  saveData();
  render();
  renderTagPicker();
  toast("Tag deleted");
}

$("subscriptionForm").addEventListener("submit", e => {
  e.preventDefault();
  const data = {
    id: editingId || crypto.randomUUID(),
    name: $("name").value.trim(),
    icon: $("icon").value.trim() || "💳",
    price: Number($("price").value),
    cycle: $("cycle").value,
    intervalWeeks: $("cycle").value === "custom" ? Number($("intervalWeeks").value) : null,
    tags: selectedTagNames,
    nextPayment: $("nextPayment").value,
    lastUsed: $("lastUsed").value
  };
  if (!data.name || !data.price || !data.nextPayment || !data.lastUsed ||
      (data.cycle === "custom" && (!Number.isInteger(data.intervalWeeks) || data.intervalWeeks < 1))) return;

  if (editingId) {
    subscriptions = subscriptions.map(s => s.id===editingId ? data : s);
    toast("Subscription updated");
  } else {
    subscriptions.push(data);
    toast("Subscription added");
  }
  saveData(); render(); closeModal();
});

$("addTopBtn").addEventListener("click", ()=>openModal());
$("emptyAddBtn").addEventListener("click", ()=>openModal());
$("closeModal").addEventListener("click", closeModal);
$("cancelBtn").addEventListener("click", closeModal);
$("sortSelect").addEventListener("change", render);
$("cycle").addEventListener("change", toggleCustomInterval);
$("tagFilterBtn").addEventListener("click", () => {
  const menu = $("tagFilterMenu");
  menu.classList.toggle("hidden");
  $("tagFilterBtn").setAttribute("aria-expanded", String(!menu.classList.contains("hidden")));
});
$("tagFilterOptions").addEventListener("click", event => {
  const editButton = event.target.closest("[data-edit-tag]");
  if (editButton) {
    editTag(editButton.dataset.editTag);
    return;
  }
  const deleteButton = event.target.closest("[data-delete-tag]");
  if (deleteButton) {
    deleteTag(deleteButton.dataset.deleteTag);
    return;
  }
  const button = event.target.closest("[data-select-tag]");
  if (!button) return;
  activeTag = button.dataset.selectTag;
  $("tagFilterMenu").classList.add("hidden");
  $("tagFilterBtn").setAttribute("aria-expanded", "false");
  render();
});
$("showTagCreatorBtn").addEventListener("click", () => {
  if (editingTagName) {
    resetTagCreator();
    return;
  }
  $("tagCreator").classList.toggle("hidden");
  $("newTagName").focus();
});
$("tagCreator").addEventListener("submit", event => {
  event.preventDefault();
  const saved = editingTagName
    ? updateTag(editingTagName, $("newTagName").value, $("newTagColor").value)
    : createTag($("newTagName").value, $("newTagColor").value);
  if (!saved) return;
  const message = editingTagName ? "Tag updated" : "Tag created";
  resetTagCreator();
  render();
  renderTagPicker();
  toast(message);
});
$("tagPickerBtn").addEventListener("click", () => $("tagPickerMenu").classList.toggle("hidden"));
$("tagPickerMenu").addEventListener("click", event => {
  const createButton = event.target.closest("[data-show-picker-creator]");
  if (createButton) {
    $("tagPickerCreator").classList.toggle("hidden");
    $("newPickerTagName").focus();
    return;
  }
  const createTagButton = event.target.closest("[data-create-picker-tag]");
  if (createTagButton) {
    const name = $("newPickerTagName").value;
    if (!createTag(name, $("newPickerTagColor").value)) return;
    selectedTagNames = [...selectedTagNames, name.trim()];
    render();
    renderTagPicker();
    toast("Tag created and selected");
    return;
  }
  const button = event.target.closest("[data-tag]");
  if (!button) return;
  const tag = button.dataset.tag;
  selectedTagNames = selectedTagNames.includes(tag)
    ? selectedTagNames.filter(name => name !== tag)
    : [...selectedTagNames, tag];
  renderTagPicker();
});
$("modal").querySelector(".modal-backdrop").addEventListener("click", closeModal);
document.addEventListener("keydown", e => { if(e.key==="Escape") closeModal(); });

render();
