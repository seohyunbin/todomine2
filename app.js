const STORAGE_KEY = "vacay_timetable_items_v1";
const PHOTO_KEY = "vacay_timetable_photos_v1";
const NOTIFIED_KEY = "vacay_timetable_notified_v1";

const today = startOfDay(new Date());
let selectedDate = new Date(today);
let items = loadItems();
let photosByDate = loadPhotos();
let editingId = null;
let reminderTimers = [];
let clockTimer = null;

const els = {
  weekStrip: document.getElementById("weekStrip"),
  selectedDateLabel: document.getElementById("selectedDateLabel"),
  selectedClockLabel: document.getElementById("selectedClockLabel"),
  dayPhotoButton: document.getElementById("dayPhotoButton"),
  dayPhotoPreview: document.getElementById("dayPhotoPreview"),
  dayPhotoPlaceholder: document.getElementById("dayPhotoPlaceholder"),
  dayPhotoInput: document.getElementById("dayPhotoInput"),
  scheduleTitle: document.getElementById("scheduleTitle"),
  reminderBanner: document.getElementById("reminderBanner"),
  scheduleList: document.getElementById("scheduleList"),
  scheduleTemplate: document.getElementById("scheduleTemplate"),
  homeBtn: document.getElementById("homeBtn"),
  addBtn: document.getElementById("addBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  itemSheetBackdrop: document.getElementById("itemSheetBackdrop"),
  itemSheetMode: document.getElementById("itemSheetMode"),
  closeItemSheetBtn: document.getElementById("closeItemSheetBtn"),
  cancelItemBtn: document.getElementById("cancelItemBtn"),
  itemForm: document.getElementById("itemForm"),
  itemDateInput: document.getElementById("itemDateInput"),
  itemTimeInput: document.getElementById("itemTimeInput"),
  itemTitleInput: document.getElementById("itemTitleInput"),
  itemMemoInput: document.getElementById("itemMemoInput"),
  settingsSheetBackdrop: document.getElementById("settingsSheetBackdrop"),
  closeSettingsSheetBtn: document.getElementById("closeSettingsSheetBtn"),
  settingsList: document.getElementById("settingsList"),
  enableNotificationBtn: document.getElementById("enableNotificationBtn"),
  toast: document.getElementById("toast"),
};

seedIfEmpty();
renderAll();
registerPwa();
startClock();

els.homeBtn.addEventListener("click", () => {
  closeSheets();
});

els.addBtn.addEventListener("click", () => openItemSheet());
els.settingsBtn.addEventListener("click", () => openSettingsSheet());
els.closeItemSheetBtn.addEventListener("click", closeItemSheet);
els.cancelItemBtn.addEventListener("click", closeItemSheet);
els.closeSettingsSheetBtn.addEventListener("click", closeSettingsSheet);
els.dayPhotoButton.addEventListener("click", () => els.dayPhotoInput.click());
els.dayPhotoInput.addEventListener("change", handleDayPhotoChange);
els.itemForm.addEventListener("submit", handleItemSubmit);
els.enableNotificationBtn.addEventListener("click", requestReminderPermission);

els.itemSheetBackdrop.addEventListener("click", (event) => {
  if (event.target === els.itemSheetBackdrop) closeItemSheet();
});

els.settingsSheetBackdrop.addEventListener("click", (event) => {
  if (event.target === els.settingsSheetBackdrop) closeSettingsSheet();
});

function seedIfEmpty() {
  if (localStorage.getItem(STORAGE_KEY) !== null) return;
  items = [];
  saveItems(items);
}

function renderAll() {
  renderHeader();
  renderWeekStrip();
  renderScheduleList();
  renderDayPhoto();
  scheduleReminders();
}

function renderHeader() {
  els.selectedDateLabel.textContent = formatSelectedDate(selectedDate);
  if (els.scheduleTitle) {
    els.scheduleTitle.textContent = "";
    els.scheduleTitle.classList.add("hidden");
  }
  els.selectedClockLabel.textContent = formatClock(new Date());
}

function startClock() {
  if (clockTimer) clearInterval(clockTimer);
  let lastMinute = new Date().getMinutes();
  clockTimer = setInterval(() => {
    const now = new Date();
    els.selectedClockLabel.textContent = formatClock(now);
    if (now.getMinutes() !== lastMinute) {
      lastMinute = now.getMinutes();
      if (isSameDay(selectedDate, today)) {
        renderScheduleList();
      }
    }
    if (isSameDay(selectedDate, today)) {
      // reminder timers are managed when data changes, not every tick
    }
  }, 1000);
}

function renderWeekStrip() {
  els.weekStrip.innerHTML = "";
  const start = startOfWeek(selectedDate);

  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(start, offset);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "week-day";
    button.setAttribute("aria-label", formatSelectedDate(date));
    if (isSameDay(date, selectedDate)) button.classList.add("selected");
    if (isSameDay(date, today)) button.classList.add("today");
    button.addEventListener("click", () => {
      selectedDate = new Date(date);
      renderAll();
    });

    const dayLabel = document.createElement("span");
    dayLabel.className = "week-day-name";
    dayLabel.textContent = formatWeekdayShort(date);

    const dayNumber = document.createElement("strong");
    dayNumber.className = "week-day-number";
    dayNumber.textContent = String(date.getDate());

    button.append(dayLabel, dayNumber);
    els.weekStrip.appendChild(button);
  }
}

function renderDayPhoto() {
  const key = formatDate(selectedDate);
  const photo = photosByDate[key];
  if (photo) {
    els.dayPhotoPreview.src = photo;
    els.dayPhotoPreview.classList.remove("hidden");
    els.dayPhotoPlaceholder.classList.add("hidden");
  } else {
    els.dayPhotoPreview.removeAttribute("src");
    els.dayPhotoPreview.classList.add("hidden");
    els.dayPhotoPlaceholder.classList.remove("hidden");
  }
}

function renderScheduleList() {
  els.scheduleList.innerHTML = "";
  const sortedItems = getSortedItemsForDate(selectedDate);
  const list = getDisplayItemsForDate(selectedDate, sortedItems);
  const activeId = getActiveItemIdForDate(selectedDate, sortedItems);

  if (!list.length) return;

  list.forEach((item) => {
    const node = els.scheduleTemplate.content.cloneNode(true);
    const card = node.querySelector(".schedule-item");
    const time = node.querySelector(".schedule-time");
    const title = node.querySelector(".schedule-title");
    const memo = node.querySelector(".schedule-memo");
    const checkBtn = node.querySelector(".check-btn");

    time.textContent = formatTimeLabel(item.time);
    title.textContent = item.title;
    memo.textContent = item.memo || "";
    checkBtn.classList.toggle("checked", Boolean(item.done));
    checkBtn.setAttribute("aria-pressed", String(Boolean(item.done)));

    if (item.memo) {
      memo.classList.remove("hidden");
    } else {
      memo.classList.add("hidden");
    }

    if (isSameDay(selectedDate, today) && item.id === activeId) {
      card.classList.add("active");
    }
    if (isSameDay(selectedDate, today) && isPastTime(item.time)) {
      card.classList.add("past");
    }
    if (item.done) {
      card.classList.add("done");
    }

    checkBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      item.done = !item.done;
      saveItems(items);
      renderScheduleList();
      renderSettingsList();
      scheduleReminders();
    });

    card.addEventListener("click", () => openItemSheet(item));

    els.scheduleList.appendChild(node);
  });
}

function getSortedItemsForDate(date) {
  const key = formatDate(date);
  return items
    .filter((item) => item.date === key)
    .slice()
    .sort((a, b) => compareTime(a.time, b.time));
}

function getDisplayItemsForDate(date, dayItems = getSortedItemsForDate(date)) {
  if (!isSameDay(date, today) || !dayItems.length) {
    return dayItems;
  }

  const activeIndex = getActiveItemIndex(dayItems);
  if (activeIndex < 0) return dayItems;

  const activeItem = dayItems[activeIndex];
  const futureItems = dayItems.filter((_, index) => index > activeIndex);
  const pastItems = dayItems.filter((_, index) => index < activeIndex);
  return [activeItem, ...futureItems, ...pastItems];
}

function getActiveItemIdForDate(date, dayItems) {
  if (!isSameDay(date, today) || !dayItems.length) return null;
  const activeIndex = getActiveItemIndex(dayItems);
  return activeIndex >= 0 ? dayItems[activeIndex].id : null;
}

function getActiveItemIndex(list) {
  const nowMinutes = nowToMinutes(new Date());
  const upcomingIndex = list.findIndex((item) => timeToMinutes(item.time) >= nowMinutes);
  return upcomingIndex >= 0 ? upcomingIndex : list.length - 1;
}

function isPastTime(timeString) {
  if (!isSameDay(selectedDate, today)) return false;
  return timeToMinutes(timeString) < nowToMinutes(new Date());
}

function openItemSheet(item = null) {
  editingId = item?.id ?? null;
  els.itemSheetMode.textContent = item ? "일정 수정" : "일정 추가";
  els.itemForm.reset();
  els.itemDateInput.value = item?.date ?? formatDate(selectedDate);
  els.itemTimeInput.value = item?.time ?? "08:00";
  els.itemTitleInput.value = item?.title ?? "";
  els.itemMemoInput.value = item?.memo ?? "";
  els.itemSheetBackdrop.classList.remove("hidden");
  requestAnimationFrame(() => els.itemTitleInput.focus());
}

function closeItemSheet() {
  els.itemSheetBackdrop.classList.add("hidden");
  editingId = null;
}

function openSettingsSheet(open = true) {
  renderSettingsList();
  if (open) {
    els.settingsSheetBackdrop.classList.remove("hidden");
  }
}

function closeSettingsSheet() {
  els.settingsSheetBackdrop.classList.add("hidden");
}

function closeSheets() {
  closeItemSheet();
  closeSettingsSheet();
}

function renderSettingsList() {
  els.settingsList.innerHTML = "";

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "helper-text";
    empty.textContent = "아직 등록된 일정이 없어.";
    els.settingsList.appendChild(empty);
    return;
  }

  items
    .slice()
    .sort((a, b) => {
      const dayDiff = a.date.localeCompare(b.date);
      if (dayDiff !== 0) return dayDiff;
      return compareTime(a.time, b.time);
    })
    .forEach((item) => {
      const row = document.createElement("article");
      row.className = "manage-item";

      const info = document.createElement("div");
      const title = document.createElement("h4");
      const meta = document.createElement("p");
      title.textContent = item.title;
      meta.textContent = `${formatDateLabel(item.date)} · ${formatTimeLabel(item.time)}`;
      info.append(title, meta);

      const actions = document.createElement("div");
      actions.className = "manage-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "small-btn";
      editBtn.textContent = "수정";
      editBtn.addEventListener("click", () => openItemSheet(item));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "small-btn delete";
      deleteBtn.textContent = "삭제";
      deleteBtn.addEventListener("click", () => {
        if (!confirm(`"${item.title}" 일정을 삭제할까?`)) return;
        items = items.filter((entry) => entry.id !== item.id);
        saveItems(items);
        renderAll();
        renderSettingsList();
      });

      actions.append(editBtn, deleteBtn);
      row.append(info, actions);
      els.settingsList.appendChild(row);
    });
}

function handleItemSubmit(event) {
  event.preventDefault();

  const payload = {
    id: editingId || crypto.randomUUID(),
    date: els.itemDateInput.value,
    time: els.itemTimeInput.value,
    title: els.itemTitleInput.value.trim(),
    memo: els.itemMemoInput.value.trim(),
    done: editingId ? Boolean(items.find((entry) => entry.id === editingId)?.done) : false,
  };

  if (!payload.date || !payload.time || !payload.title) return;

  const index = items.findIndex((entry) => entry.id === payload.id);
  if (index >= 0) {
    items[index] = { ...items[index], ...payload };
  } else {
    items.push(payload);
  }

  items.sort((a, b) => {
    const dayDiff = a.date.localeCompare(b.date);
    if (dayDiff !== 0) return dayDiff;
    return compareTime(a.time, b.time);
  });

  saveItems(items);
  closeItemSheet();
  renderAll();
  renderSettingsList();
}

async function handleDayPhotoChange() {
  const file = els.dayPhotoInput.files?.[0];
  if (!file) return;
  const dataUrl = await fileToDataUrl(file);
  photosByDate[formatDate(selectedDate)] = dataUrl;
  savePhotos(photosByDate);
  els.dayPhotoInput.value = "";
  renderDayPhoto();
}

function requestReminderPermission() {
  if (!("Notification" in window)) {
    showToast("이 브라우저는 알림을 지원하지 않아.");
    return;
  }

  Notification.requestPermission().then((permission) => {
    if (permission === "granted") {
      showToast("알림이 허용됐어.");
      scheduleReminders();
    } else {
      showToast("알림 허용이 필요해.");
    }
  });
}

function scheduleReminders() {
  reminderTimers.forEach((timer) => clearTimeout(timer));
  reminderTimers = [];

  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (!isSameDay(selectedDate, today)) return;

  const now = new Date();
  const notified = loadNotified();
  const dayKey = formatDate(selectedDate);

  items
    .filter((item) => item.date === dayKey && !item.done)
    .forEach((item) => {
      const scheduleTime = parseDateTime(item.date, item.time);
      const remindAt = new Date(scheduleTime.getTime() - 3 * 60 * 1000);
      const reminderKey = `${item.id}:${dayKey}`;

      if (notified[reminderKey]) return;
      if (remindAt <= now && scheduleTime > now) {
        fireReminder(item, reminderKey);
        return;
      }
      if (remindAt > now) {
        const delay = remindAt.getTime() - now.getTime();
        const timer = setTimeout(() => fireReminder(item, reminderKey), delay);
        reminderTimers.push(timer);
      }
    });
}

function fireReminder(item, reminderKey) {
  const message = `${formatTimeLabel(item.time)} ${item.title}`;
  saveNotified({
    ...loadNotified(),
    [reminderKey]: true,
  });

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification("3분 전 알림", {
        body: message,
        badge: "./icon.svg",
      });
    } catch {
      // noop
    }
  }

  showToast(`곧 시작: ${message}`);
}

function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast.hideTimer);
  showToast.hideTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2500);
}

function formatDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatDateLabel(dateString) {
  const date = parseDateKey(dateString);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatSelectedDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatSelectedDateShort(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatWeekdayShort(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
  })
    .format(date)
    .replace(".", "")
    .toUpperCase();
}

function formatClock(date) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatTimeLabel(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function compareTime(a, b) {
  return compareTimeMinutes(a, b);
}

function compareTimeMinutes(a, b) {
  return timeToMinutes(a) - timeToMinutes(b);
}

function timeToMinutes(timeString) {
  const [hours, minutes] = String(timeString).split(":").map(Number);
  return hours * 60 + minutes;
}

function nowToMinutes(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function parseDateKey(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseDateTime(dateString, timeString) {
  const date = parseDateKey(dateString);
  const [hours, minutes] = timeString.split(":").map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function isSameDay(a, b) {
  return formatDate(a) === formatDate(b);
}

function startOfWeek(date) {
  const day = startOfDay(date).getDay();
  return addDays(date, -((day + 6) % 7));
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function loadItems() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveItems(nextItems) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextItems));
}

function loadPhotos() {
  try {
    return JSON.parse(localStorage.getItem(PHOTO_KEY) || "{}");
  } catch {
    return {};
  }
}

function savePhotos(nextPhotos) {
  localStorage.setItem(PHOTO_KEY, JSON.stringify(nextPhotos));
}

function loadNotified() {
  try {
    return JSON.parse(localStorage.getItem(NOTIFIED_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveNotified(nextNotified) {
  localStorage.setItem(NOTIFIED_KEY, JSON.stringify(nextNotified));
}

async function fileToDataUrl(file) {
  const original = await readFileAsDataUrl(file);
  try {
    return await compressImageDataUrl(original, 1400, 0.86);
  } catch {
    return original;
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(dataUrl, maxSide = 1400, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          resolve(dataUrl);
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = reject;
    image.src = dataUrl;
  });
}

function registerPwa() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
