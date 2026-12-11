// ---------- Names ----------

const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthNames = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// ---------- Date and time helpers ----------

// Returns the Monday of the week that contains the given date
function getStartOfWeek(date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  // getDay(): Sunday = 0, Monday = 1 ... Saturday = 6
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

// Turns a Date into a text key like "2026-11-20" (used to match events to days)
function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

// Turns "2026-11-20" back into a Date
function parseDateKey(key) {
  const parts = key.split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

// "09:30" becomes 570 (minutes since midnight)
function toMinutes(time24) {
  const parts = time24.split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

// 570 becomes "09:30"
function fromMinutes(minutes) {
  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  return hour + ":" + minute;
}

// "13:00" becomes "1:00 PM"
function formatTime(time24) {
  const parts = time24.split(":");
  const hour = Number(parts[0]) % 24; // so "24:00" shows as 12:00 AM
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return hour12 + ":" + parts[1] + " " + suffix;
}

// 13 becomes "1 PM" (used for the labels down the side)
function hourLabel(hour) {
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return hour12 + (hour >= 12 ? " PM" : " AM");
}

// Two minute counts become "9:00 AM – 10:00 AM"
function formatRange(startMinutes, endMinutes) {
  return formatTime(fromMinutes(startMinutes)) + " – " + formatTime(fromMinutes(endMinutes));
}

// "2026-11-20" becomes "Fri, Nov 20"
function formatLongDate(dateKey) {
  const date = parseDateKey(dateKey);
  return dayNames[(date.getDay() + 6) % 7] + ", " + monthNames[date.getMonth()] + " " + date.getDate();
}

function isSameDay(a, b) {
  return a.toDateString() === b.toDateString();
}

// Keeps a number between a minimum and a maximum
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

// ---------- Data ----------

const today = new Date();
// The Monday of the week being shown. The Previous / Next buttons change this.
let weekStart = getStartOfWeek(today);

// Sample events shown until you connect a CSV file (day: 0 = Monday ... 6 = Sunday)
// Once a file is connected, the events in that file replace these.
const sampleEvents = [
  { day: 0, time: "09:00", end: "10:00", title: "Calculus lecture", color: "#2f5bea", notes: "Room 204. Bring calculator." },
  { day: 0, time: "16:00", end: "20:00", title: "Work shift", color: "#e07b1f", notes: "" },
  { day: 1, time: "10:30", end: "12:30", title: "Biology lab", color: "#1f9d6b", notes: "" },
  { day: 2, time: "09:00", end: "10:00", title: "Calculus lecture", color: "#2f5bea", notes: "" },
  { day: 2, time: "19:00", end: "21:00", title: "Study group", color: "#8a4fd6", notes: "Library, 2nd floor" },
  { day: 3, time: "10:30", end: "12:30", title: "Biology lab", color: "#1f9d6b", notes: "" },
  { day: 3, time: "17:30", end: "19:00", title: "Volunteer shift", color: "#d6457a", notes: "" },
  { day: 4, time: "13:00", end: "14:30", title: "Chemistry test", color: "#d63a3a", notes: "Chapters 5 to 8" },
  { day: 5, time: "08:00", end: "09:00", title: "Morning run", color: "#1f9d6b", notes: "" },
];

// The list of all events. Each event has an id, date, time, end, title, color, and notes.
// (The id is only used by the page to tell events apart. It is not saved in the CSV.)
const events = [];
let nextId = 1;

function addEvent(event) {
  event.recurrence = event.recurrence || "none";
  event.doneDates = event.doneDates || [];
  event.done = Boolean(event.done);
  event.id = nextId;
  nextId++;
  events.push(event);
}

// The event whose details are showing (null if none)
let selectedId = null;
let selectedDate = null;
// The event being edited in the form (null when the form is adding a new event)
let editingId = null;

// The CSV file that the Save button writes to (null until you connect or save one)
let fileHandle = null;
// A file the browser remembered from last time that needs one click to reconnect
let pendingHandle = null;

// True when you have added, moved, or imported events that are not saved to the file yet.
// The orange "Unsaved changes" note at the top of the page follows this.
let hasUnsavedChanges = false;
const unsavedBadge = document.getElementById("unsaved-badge");

function setUnsaved(value) {
  hasUnsavedChanges = value;
  unsavedBadge.hidden = !value;
}

// Turn the sample events (which use day numbers) into real dated events
sampleEvents.forEach(function (sample) {
  const date = new Date(weekStart);
  date.setDate(weekStart.getDate() + sample.day);
  addEvent({
    date: toDateKey(date),
    time: sample.time,
    end: sample.end,
    title: sample.title,
    color: sample.color,
    notes: sample.notes,
    done: false,
  });
});

// ---------- Drawing the calendar ----------

const HOUR_H = 48;      // height of one hour in pixels (keep in sync with --hour-h in style.css)
const SNAP = 15;        // events snap to 15-minute steps when you drag
const MIN_BLOCK_H = 18; // shortest an event block is ever drawn

const scroller = document.getElementById("calendar-scroll");
const calendarHead = document.getElementById("calendar-head");
const weekGrid = document.getElementById("week-grid");
let dayColumns = []; // the 7 day columns, used to work out where you drop an event

scroller.style.setProperty("--hour-h", HOUR_H + "px");

// Works out where each event sits when events overlap, so they sit side by side.
// Returns a list of { event, start, endMin, col, cols }.
function layoutEvents(dayEvents) {
  const sorted = dayEvents.slice().sort(function (a, b) {
    return toMinutes(a.time) - toMinutes(b.time) || toMinutes(a.end) - toMinutes(b.end);
  });

  const result = [];
  let cluster = [];   // a group of events that overlap each other
  let clusterEnd = 0; // when the latest event in the group ends

  function finishCluster() {
    const columnEnds = []; // when each side-by-side column becomes free
    cluster.forEach(function (item) {
      let col = columnEnds.findIndex(function (end) {
        return end <= item.start;
      });
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(0);
      }
      columnEnds[col] = item.endMin;
      item.col = col;
    });
    cluster.forEach(function (item) {
      item.cols = columnEnds.length;
      result.push(item);
    });
    cluster = [];
  }

  sorted.forEach(function (event) {
    const start = toMinutes(event.time);
    const endMin = toMinutes(event.end);
    if (cluster.length > 0 && start >= clusterEnd) {
      finishCluster();
      clusterEnd = 0;
    }
    cluster.push({ event: event, start: start, endMin: endMin });
    clusterEnd = Math.max(clusterEnd, endMin);
  });

  if (cluster.length > 0) {
    finishCluster();
  }
  return result;
}

function createEventBlock(item, dayIndex) {
  const event = item.event;
  const block = document.createElement("div");
  block.className = "event";
  if (item.endMin - item.start <= 30) {
    block.classList.add("is-short");
  }
  if (event.id === selectedId && (!selectedDate || event.occurrenceDate === selectedDate)) {
    block.classList.add("is-selected");
  }
  if (event.done) {
    block.classList.add("is-done");
  }

  block.dataset.day = dayIndex;
  block.tabIndex = 0;
  block.style.setProperty("--event-color", event.color);
  block.style.top = (item.start / 60) * HOUR_H + "px";
  block.style.height = Math.max(((item.endMin - item.start) / 60) * HOUR_H, MIN_BLOCK_H) + "px";
  block.style.left = "calc(" + (item.col / item.cols) * 100 + "% + 2px)";
  block.style.width = "calc(" + 100 / item.cols + "% - 4px)";

  // Hovering shows the full details
  block.title =
    event.title + "\n" + formatRange(item.start, item.endMin) +
    (event.notes ? "\n" + event.notes : "");

  const title = document.createElement("span");
  title.className = "event-title";
  title.textContent = event.title;

  const time = document.createElement("span");
  time.className = "event-time";
  time.textContent = formatRange(item.start, item.endMin);

  const doneLabel = document.createElement("label");
  doneLabel.className = "event-done";
  doneLabel.title = event.done ? "Mark event as not done" : "Mark event as done";
  doneLabel.addEventListener("pointerdown", function (pointerEvent) {
    pointerEvent.stopPropagation();
  });
  const doneCheckbox = document.createElement("input");
  doneCheckbox.type = "checkbox";
  doneCheckbox.checked = Boolean(event.done);
  doneCheckbox.setAttribute("aria-label", (event.done ? "Mark as not done: " : "Mark as done: ") + event.title);
  doneLabel.append(doneCheckbox);
  doneCheckbox.addEventListener("pointerdown", function (pointerEvent) {
    pointerEvent.stopPropagation();
  });
  doneCheckbox.addEventListener("change", function (changeEvent) {
    changeEvent.stopPropagation();
    const masterEvent = event.seriesEvent || event;
    if (masterEvent.recurrence && masterEvent.recurrence !== "none") {
      const doneDates = masterEvent.doneDates || [];
      const dateIndex = doneDates.indexOf(item.occurrenceDate);
      if (doneCheckbox.checked && dateIndex === -1) {
        doneDates.push(item.occurrenceDate);
      } else if (!doneCheckbox.checked && dateIndex !== -1) {
        doneDates.splice(dateIndex, 1);
      }
      masterEvent.doneDates = doneDates;
    } else {
      masterEvent.done = doneCheckbox.checked;
    }
    markUnsaved();
    renderWeek();
  });
  doneCheckbox.addEventListener("keydown", function (keyEvent) {
    keyEvent.stopPropagation();
  });

  const handle = document.createElement("div");
  handle.className = "resize-handle";

  block.append(title, time, doneLabel, handle);

  // Dragging: press on the block to move it, or on the bottom strip to change its length
  block.addEventListener("pointerdown", function (pointerEvent) {
    if (pointerEvent.button !== 0 || pointerEvent.target.closest(".event-done")) {
      return;
    }
    const mode = pointerEvent.target === handle ? "resize" : "move";
    beginDrag(pointerEvent, block, event, mode);
  });
  block.addEventListener("pointermove", function (pointerEvent) {
    if (drag && drag.block === block) {
      handleDragMove(pointerEvent);
    }
  });
  block.addEventListener("pointerup", function () {
    if (drag && drag.block === block) {
      finishDrag();
    }
  });
  block.addEventListener("pointercancel", function () {
    if (drag && drag.block === block) {
      drag = null;
      renderWeek(); // puts the block back where it was
    }
  });

  // Keyboard: Enter or Space opens the details
  block.addEventListener("keydown", function (keyEvent) {
    if (keyEvent.key === "Enter" || keyEvent.key === " ") {
      keyEvent.preventDefault();
      selectEvent(event.id, item.occurrenceDate);
    }
  });

  return block;
}

function renderWeek() {
  // Header text like "Nov 16 – Nov 22"
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  document.getElementById("week-range").textContent =
    monthNames[weekStart.getMonth()] + " " + weekStart.getDate() +
    " – " +
    monthNames[weekEnd.getMonth()] + " " + weekEnd.getDate();

  calendarHead.innerHTML = "";
  weekGrid.innerHTML = "";
  dayColumns = [];

  // Top-left corner above the hour labels
  calendarHead.append(document.createElement("div"));

  // Hour labels down the left side (the 12 AM label is left out to save space)
  const timeColumn = document.createElement("div");
  timeColumn.className = "time-column";
  for (let hour = 1; hour < 24; hour++) {
    const label = document.createElement("div");
    label.className = "time-label";
    label.style.top = hour * HOUR_H + "px";
    label.textContent = hourLabel(hour);
    timeColumn.append(label);
  }
  weekGrid.append(timeColumn);

  // One heading and one column for each day
  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + i);
    const dateKey = toDateKey(date);
    const isToday = isSameDay(date, today);

    const head = document.createElement("div");
    head.className = "day-head";
    if (isToday) {
      head.classList.add("is-today");
    }
    const name = document.createElement("span");
    name.textContent = dayNames[i];
    const dateNumber = document.createElement("span");
    dateNumber.className = "day-date";
    dateNumber.textContent = date.getDate();
    head.append(name, dateNumber);
    calendarHead.append(head);

    const column = document.createElement("div");
    column.className = "day-column";
    if (isToday) {
      column.classList.add("is-today");
    }

    const dayEvents = [];
    events.forEach(function (event) {
      if (!isEventOnDate(event, date)) {
        return;
      }
      const occurrenceDone = event.recurrence && event.recurrence !== "none"
        ? (event.doneDates || []).indexOf(dateKey) !== -1
        : Boolean(event.done);
      dayEvents.push(Object.assign({}, event, {
        occurrenceDate: dateKey,
        done: occurrenceDone,
        seriesEvent: event,
      }));
    });
    layoutEvents(dayEvents).forEach(function (item) {
      column.append(createEventBlock(item, i));
    });

    weekGrid.append(column);
    dayColumns.push(column);
  }

  renderDetails();
}

// Returns whether an event series has an occurrence on the given calendar date.
function isEventOnDate(event, date) {
  const dateKey = toDateKey(date);
  if (!event.recurrence || event.recurrence === "none") {
    return event.date === dateKey;
  }
  if (dateKey < event.date) {
    return false;
  }
  const start = parseDateKey(event.date);
  if (event.recurrence === "daily") {
    return true;
  }
  if (event.recurrence === "weekly") {
    return date.getDay() === start.getDay();
  }
  if (event.recurrence === "monthly") {
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    return date.getDate() === Math.min(start.getDate(), lastDay);
  }
  return event.date === dateKey;
}

// ---------- Week navigation ----------

function changeWeek(days) {
  weekStart = new Date(weekStart);
  weekStart.setDate(weekStart.getDate() + days);
  renderWeek();
}

document.getElementById("prev-week").addEventListener("click", function () {
  changeWeek(-7);
});

document.getElementById("next-week").addEventListener("click", function () {
  changeWeek(7);
});

document.getElementById("this-week").addEventListener("click", function () {
  weekStart = getStartOfWeek(new Date());
  renderWeek();
});

// ---------- Event details panel ----------

const detailsPanel = document.getElementById("event-details");
const detailsTitle = document.getElementById("details-title");
const detailsWhen = document.getElementById("details-when");
const detailsNotes = document.getElementById("details-notes");

function selectEvent(id, date) {
  selectedId = id;
  selectedDate = date || null;
  renderWeek();
}

// Shows the panel for the selected event, or hides it if there is none
function renderDetails() {
  const event = events.find(function (e) {
    return e.id === selectedId;
  });

  if (!event) {
    selectedId = null;
    detailsPanel.hidden = true;
    return;
  }

  detailsPanel.style.setProperty("--event-color", event.color);
  detailsTitle.textContent = event.title;
  detailsWhen.textContent =
    formatLongDate(event.date) + " · " + formatRange(toMinutes(event.time), toMinutes(event.end));
  detailsWhen.textContent = detailsWhen.textContent.replace(
    formatLongDate(event.date), formatLongDate(selectedDate || event.date)
  );
  detailsNotes.textContent = event.notes || "No notes.";
  if (event.recurrence && event.recurrence !== "none") {
    detailsNotes.textContent = "Repeats " + event.recurrence + (event.notes ? "\n" + event.notes : "");
  }
  detailsPanel.hidden = false;
}

document.getElementById("close-details").addEventListener("click", function () {
  selectedId = null;
  selectedDate = null;
  renderWeek();
});

// Edit opens the form with this event's details filled in
document.getElementById("edit-button").addEventListener("click", function () {
  const event = events.find(function (e) {
    return e.id === selectedId;
  });
  if (event) {
    openForm(event);
  }
});

document.getElementById("delete-button").addEventListener("click", function () {
  const index = events.findIndex(function (e) {
    return e.id === selectedId;
  });
  if (index === -1) {
    return;
  }
  const doomed = events[index];
  const deleteMessage = doomed.recurrence && doomed.recurrence !== "none"
    ? "Delete \u201C" + doomed.title + "\u201D and all of its repeating events?"
    : "Delete \u201C" + doomed.title + "\u201D?";
  if (!confirm(deleteMessage)) {
    return;
  }
  events.splice(index, 1);
  // If that event was open in the edit form, close the form too
  if (editingId === doomed.id) {
    closeForm();
  }
  selectedId = null;
  selectedDate = null;
  markUnsaved();
  renderWeek();
});

// ---------- Dragging events ----------

// Holds the details of the drag happening right now (null when nothing is being dragged)
let drag = null;

function beginDrag(pointerEvent, block, event, mode) {
  pointerEvent.preventDefault();
  block.setPointerCapture(pointerEvent.pointerId);

  const startMinutes = toMinutes(event.time);
  const endMinutes = toMinutes(event.end);

  drag = {
    block: block,
    event: event,
    mode: mode, // "move" or "resize"
    startX: pointerEvent.clientX,
    startY: pointerEvent.clientY,
    startScroll: scroller.scrollTop,
    origIndex: Number(block.dataset.day),
    origStart: startMinutes,
    origEnd: endMinutes,
    newIndex: Number(block.dataset.day),
    newStart: startMinutes,
    newEnd: endMinutes,
    moved: false,
  };
}

function handleDragMove(pointerEvent) {
  const dx = pointerEvent.clientX - drag.startX;
  // Include any scrolling that happened since the drag began
  const dy = pointerEvent.clientY - drag.startY + (scroller.scrollTop - drag.startScroll);

  // Small wiggles count as a click, not a drag
  if (!drag.moved && Math.hypot(dx, dy) < 4) {
    return;
  }
  if (!drag.moved) {
    drag.moved = true;
    drag.block.classList.add("is-dragging");
  }

  // How many minutes the pointer moved, rounded to the nearest 15
  const deltaMinutes = Math.round(((dy / HOUR_H) * 60) / SNAP) * SNAP;
  const timeText = drag.block.querySelector(".event-time");

  if (drag.mode === "move") {
    const duration = drag.origEnd - drag.origStart;
    drag.newStart = clamp(drag.origStart + deltaMinutes, 0, 1440 - duration);
    drag.newEnd = drag.newStart + duration;

    // Which day column the pointer is over
    const firstColumn = dayColumns[0].getBoundingClientRect();
    drag.newIndex = clamp(Math.floor((pointerEvent.clientX - firstColumn.left) / firstColumn.width), 0, 6);

    drag.block.style.top = (drag.newStart / 60) * HOUR_H + "px";
    drag.block.style.transform = "translateX(" + (drag.newIndex - drag.origIndex) * firstColumn.width + "px)";
  } else {
    drag.newEnd = clamp(drag.origEnd + deltaMinutes, drag.origStart + SNAP, 1440);
    drag.block.style.height =
      Math.max(((drag.newEnd - drag.origStart) / 60) * HOUR_H, MIN_BLOCK_H) + "px";
  }

  timeText.textContent = formatRange(drag.newStart, drag.newEnd);
}

function finishDrag() {
  const finished = drag;
  drag = null;

  // No real movement: treat it as a click and open the details
  if (!finished.moved) {
    selectEvent(finished.event.id, finished.event.occurrenceDate);
    return;
  }

  const event = finished.event.seriesEvent || finished.event;
  const oldDate = event.date;
  const oldTime = event.time;
  const oldEnd = event.end;

  if (finished.mode === "move") {
    const newDate = new Date(weekStart);
    newDate.setDate(weekStart.getDate() + finished.newIndex);
    event.date = toDateKey(newDate);
    event.time = fromMinutes(finished.newStart);
  }
  event.end = fromMinutes(finished.newEnd);

  const changed = event.date !== oldDate || event.time !== oldTime || event.end !== oldEnd;
  if (changed) {
    markUnsaved();
  }

  selectedId = event.id;
  selectedDate = event.date;
  renderWeek();
}

// ---------- CSV: turning events into text and back ----------

// New columns are appended so CSV files from earlier versions still load.
const CSV_COLUMNS = ["date", "time", "title", "color", "notes", "end", "done", "repeat", "doneDates"];

// Wraps a value in quotes if it has a comma, quote, or line break in it.
// A quote inside the value is written as two quotes ("") in CSV.
function csvEscape(value) {
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

function eventsToCSV() {
  const lines = [CSV_COLUMNS.join(",")];
  events.forEach(function (event) {
    const row = CSV_COLUMNS.map(function (column) {
      const value = column === "doneDates" ? (event.doneDates || []).join("|") : event[column];
      return csvEscape(value);
    });
    lines.push(row.join(","));
  });
  return lines.join("\r\n");
}

// Reads CSV text and returns a list of rows, where each row is a list of values.
// It goes one character at a time so it can handle commas and line breaks
// inside quoted values (like notes).
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'; // two quotes in a row means one real quote
          i++;
        } else {
          inQuotes = false; // closing quote
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") {
        i++; // treat Windows line breaks (\r\n) as one
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  // Save the last row if the file does not end with a line break
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

// Turns parsed CSV rows into events. Returns the good events and how many rows were skipped.
// Returns null if the first row is not a planner header.
function rowsToEvents(rows) {
  const loaded = [];
  let skipped = 0;

  // Accept planner CSVs from older versions, with or without newer columns.
  const header = rows[0]
    .map(function (name) {
      return name.trim().toLowerCase();
    })
    .join(",");
  const currentFormat = header === CSV_COLUMNS.join(",");
  const doneFormat = header === CSV_COLUMNS.slice(0, 7).join(",");
  const endFormat = header === CSV_COLUMNS.slice(0, 6).join(",");
  const oldFormat = header === CSV_COLUMNS.slice(0, 5).join(",");
  if (!currentFormat && !doneFormat && !endFormat && !oldFormat) {
    return null;
  }

  rows.slice(1).forEach(function (row) {
    // Ignore completely empty lines
    if (row.length === 1 && row[0].trim() === "") {
      return;
    }

    const date = (row[0] || "").trim();
    const timeMatch = (row[1] || "").trim().match(/^(\d{1,2}):(\d{2})/);
    const title = (row[2] || "").trim();
    const color = (row[3] || "").trim();
    const notes = (row[4] || "").trim();

    const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date);
    const timeOk = timeMatch && Number(timeMatch[1]) < 24 && Number(timeMatch[2]) < 60;

    if (!dateOk || !timeOk || title === "") {
      skipped++;
      return;
    }

    const startMinutes = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);

    // Use the end time if there is a good one. Otherwise the event lasts one hour.
    let endMinutes = Math.min(startMinutes + 60, 1440);
    if (endFormat || doneFormat || currentFormat) {
      const endMatch = (row[5] || "").trim().match(/^(\d{1,2}):(\d{2})/);
      if (endMatch) {
        const candidate = Number(endMatch[1]) * 60 + Number(endMatch[2]);
        if (candidate > startMinutes && candidate <= 1440) {
          endMinutes = candidate;
        }
      }
    }

    loaded.push({
      date: date,
      time: fromMinutes(startMinutes), // "9:00" becomes "09:00"
      end: fromMinutes(endMinutes),
      title: title,
      color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#2f5bea", // blue if the color is missing or wrong
      notes: notes,
      done: (doneFormat || currentFormat) && /^(true|1|yes)$/i.test((row[6] || "").trim()),
      recurrence: currentFormat && ["daily", "weekly", "monthly"].indexOf((row[7] || "").trim()) !== -1
        ? (row[7] || "").trim()
        : "none",
      doneDates: currentFormat ? (row[8] || "").split("|").filter(Boolean) : [],
    });
  });

  return { loaded: loaded, skipped: skipped };
}

// ---------- Toolbar buttons ----------

const saveButton = document.getElementById("save-button");
const connectButton = document.getElementById("connect-button");
const exportButton = document.getElementById("export-button");
const importButton = document.getElementById("import-button");
const importFile = document.getElementById("import-file");
const fileMessage = document.getElementById("file-message");

// Call this whenever events change but have not been saved yet
function markUnsaved() {
  setUnsaved(true);
  fileMessage.textContent = "Unsaved changes. Press Save.";
}

// If you try to close or refresh the tab with unsaved changes, the browser asks first
window.addEventListener("beforeunload", function (unloadEvent) {
  if (hasUnsavedChanges) {
    unloadEvent.preventDefault();
    unloadEvent.returnValue = "";
  }
});

// Downloads all events as a CSV file (used by Export, and by Save in browsers without file access)
function downloadCSV() {
  // Put the CSV text in a file and click a hidden download link
  const blob = new Blob([eventsToCSV()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-week-events.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  setUnsaved(false);
  fileMessage.textContent = "Downloaded " + events.length + " events as my-week-events.csv.";
}

exportButton.addEventListener("click", function () {
  if (events.length === 0) {
    fileMessage.textContent = "There are no events to export yet.";
    return;
  }
  downloadCSV();
});

// The visible button opens the hidden file picker
importButton.addEventListener("click", function () {
  importFile.click();
});

importFile.addEventListener("change", function () {
  const file = importFile.files[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.onload = function () {
    // Remove an invisible marker some programs add to the start of the file
    const text = String(reader.result).replace(/^\uFEFF/, "");
    const rows = parseCSV(text);
    const result = rows.length > 0 ? rowsToEvents(rows) : null;

    if (result === null) {
      fileMessage.textContent =
        "That file does not look like a planner CSV. The first row should be: " +
        CSV_COLUMNS.join(",");
      return;
    }

    // Replace the current events with the ones from the file
    events.length = 0;
    result.loaded.forEach(addEvent);
    selectedId = null;
    closeForm();
    renderWeek();

    // Importing changes what is on the page, but nothing is saved until you press Save
    setUnsaved(true);
    let text2 = "Imported " + result.loaded.length + " events from " + file.name + ".";
    if (result.skipped > 0) {
      text2 += " Skipped " + result.skipped + " rows with a missing or invalid date, time, or title.";
    }
    fileMessage.textContent = text2 + " Unsaved changes. Press Save.";
  };

  reader.onerror = function () {
    fileMessage.textContent = "Could not read that file. Try again.";
  };

  reader.readAsText(file);

  // Reset the picker so you can import the same file again later
  importFile.value = "";
});

// ---------- Saving to a CSV file (Chrome and Edge) ----------

// The browser can remember a file between visits by keeping it in IndexedDB
function openHandleDB() {
  return new Promise(function (resolve, reject) {
    const request = indexedDB.open("week-planner", 1);
    request.onupgradeneeded = function () {
      request.result.createObjectStore("handles");
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

async function rememberHandle(handle) {
  const db = await openHandleDB();
  return new Promise(function (resolve, reject) {
    const tx = db.transaction("handles", "readwrite");
    tx.objectStore("handles").put(handle, "csv");
    tx.oncomplete = resolve;
    tx.onerror = function () {
      reject(tx.error);
    };
  });
}

async function getRememberedHandle() {
  const db = await openHandleDB();
  return new Promise(function (resolve, reject) {
    const request = db.transaction("handles", "readonly").objectStore("handles").get("csv");
    request.onsuccess = function () {
      resolve(request.result || null);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

// Updates the connect button's label to match what is going on
function updateConnectButton() {
  if (pendingHandle) {
    connectButton.textContent = "Reconnect to " + pendingHandle.name;
  } else if (fileHandle) {
    connectButton.textContent = "Switch CSV file";
  } else {
    connectButton.textContent = "Connect CSV file";
  }
}

// Writes all events to the connected file. Returns true if it worked.
async function saveToFile() {
  if (!fileHandle) {
    return false;
  }
  try {
    const writable = await fileHandle.createWritable();
    await writable.write(eventsToCSV());
    await writable.close();
    setUnsaved(false);
    fileMessage.textContent =
      "Saved to " + fileHandle.name + " at " +
      new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ".";
    return true;
  } catch (error) {
    fileMessage.textContent =
      "Could not save to " + fileHandle.name +
      ". Close it if it is open in another program, then press Save to try again.";
    return false;
  }
}

// Reads the file and replaces the events on the page with its events.
// The file is only connected if it reads correctly, so a wrong file never gets overwritten.
async function loadFromHandle(handle) {
  const file = await handle.getFile();
  const text = (await file.text()).replace(/^\uFEFF/, "");

  let result;
  if (text.trim() === "") {
    // An empty file is fine: it just means no events yet
    result = { loaded: [], skipped: 0 };
  } else {
    const rows = parseCSV(text);
    result = rows.length > 0 ? rowsToEvents(rows) : null;
  }

  if (result === null) {
    fileMessage.textContent =
      handle.name + " does not look like a planner CSV, so it was not connected. " +
      "The first row should be: " + CSV_COLUMNS.join(",");
    return false;
  }

  events.length = 0;
  result.loaded.forEach(addEvent);
  selectedId = null;
  closeForm();

  fileHandle = handle;
  pendingHandle = null;
  setUnsaved(false);
  updateConnectButton();
  renderWeek();

  try {
    await rememberHandle(handle);
  } catch (error) {
    // Not a problem: you will just need to click Connect again next visit
  }

  let note = "Connected to " + handle.name + ". Loaded " + result.loaded.length + " events.";
  if (result.skipped > 0) {
    note += " Skipped " + result.skipped + " rows with a missing or invalid date, time, or title.";
  }
  fileMessage.textContent = note + " Press Save to save your changes.";
  return true;
}

// Connecting replaces what is on the page, so check first if there is unsaved work
function okToReplaceEvents() {
  if (!hasUnsavedChanges) {
    return true;
  }
  return confirm("You have unsaved changes. Connecting to a file will replace them. Continue?");
}

// Lets you pick a CSV file from your folder
async function connectNewFile() {
  if (!okToReplaceEvents()) {
    return;
  }
  try {
    const handles = await window.showOpenFilePicker({
      types: [{ description: "CSV file", accept: { "text/csv": [".csv"] } }],
      multiple: false,
    });
    const handle = handles[0];

    const permission = await handle.requestPermission({ mode: "readwrite" });
    if (permission !== "granted") {
      fileMessage.textContent = "Permission to save to that file was not given, so Save will not work.";
      return;
    }
    await loadFromHandle(handle);
  } catch (error) {
    // AbortError just means you closed the picker without choosing
    if (error.name !== "AbortError") {
      fileMessage.textContent = "Could not connect to that file.";
    }
  }
}

// Asks permission again for the file the browser remembered from last time
async function reconnectRememberedFile() {
  if (!okToReplaceEvents()) {
    return;
  }
  try {
    const permission = await pendingHandle.requestPermission({ mode: "readwrite" });
    if (permission !== "granted") {
      fileMessage.textContent = "Permission was not given, so Save will not work.";
      return;
    }
    await loadFromHandle(pendingHandle);
  } catch (error) {
    pendingHandle = null;
    updateConnectButton();
    fileMessage.textContent = "Could not open the remembered file. Click Connect CSV file to pick it again.";
  }
}

connectButton.addEventListener("click", function () {
  if (pendingHandle) {
    reconnectRememberedFile();
  } else {
    connectNewFile();
  }
});

// ---------- Save button ----------

// Saves right now. What it does depends on the situation.
async function saveNow() {
  // A remembered file is waiting for permission. Loading it first keeps us from
  // overwriting it with the events currently on screen.
  if (pendingHandle) {
    fileMessage.textContent =
      "Click Reconnect first, so the events in " + pendingHandle.name + " load before saving.";
    return;
  }

  // A file is connected: write to it
  if (fileHandle) {
    await saveToFile();
    return;
  }

  // Browsers without file access (not Chrome or Edge): download a copy instead
  if (!("showSaveFilePicker" in window)) {
    downloadCSV();
    return;
  }

  // No file yet: choose where to save, then keep using that file for Save
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: "planner.csv",
      types: [{ description: "CSV file", accept: { "text/csv": [".csv"] } }],
    });
    fileHandle = handle;
    updateConnectButton();
    await saveToFile();

    try {
      await rememberHandle(handle);
    } catch (error) {
      // Not a problem: you will just need to connect again next visit
    }
  } catch (error) {
    // AbortError just means you closed the window without choosing
    if (error.name !== "AbortError") {
      fileMessage.textContent = "Could not save to that file.";
    }
  }
}

saveButton.addEventListener("click", saveNow);

// Runs once when the page opens: checks for a file connected on a past visit
async function checkRememberedFile() {
  if (!("showOpenFilePicker" in window)) {
    connectButton.disabled = true;
    fileMessage.textContent =
      "Saving to a file needs Chrome or Edge. Save and Export CSV will download a copy instead.";
    return;
  }

  try {
    const remembered = await getRememberedHandle();
    if (!remembered) {
      return;
    }

    const permission = await remembered.queryPermission({ mode: "readwrite" });
    if (permission === "granted") {
      await loadFromHandle(remembered);
    } else {
      pendingHandle = remembered;
      updateConnectButton();
      fileMessage.textContent =
        "Click Reconnect to load the events in " + remembered.name + ".";
    }
  } catch (error) {
    // No remembered file, or it could not be opened. Connect CSV file still works.
  }
}

// ---------- Add / edit event form ----------

const formSection = document.getElementById("add-event-section");
const formHeading = document.getElementById("form-heading");
const form = document.getElementById("event-form");
const titleInput = document.getElementById("event-title");
const dateInput = document.getElementById("event-date");
const timeInput = document.getElementById("event-time");
const endInput = document.getElementById("event-end");
const repeatInput = document.getElementById("event-repeat");
const colorInput = document.getElementById("event-color");
const notesInput = document.getElementById("event-notes");
const submitButton = document.getElementById("submit-button");
const cancelButton = document.getElementById("cancel-button");
const addButton = document.getElementById("add-button");
const message = document.getElementById("form-message");

// New events default to Thursday in the week currently on screen.
function defaultFormDate() {
  const thursday = new Date(weekStart);
  thursday.setDate(weekStart.getDate() + 3);
  return toDateKey(thursday);
}

// Opens the form. Pass an event to edit it, or nothing to add a new one.
function openForm(eventToEdit) {
  editingId = eventToEdit ? eventToEdit.id : null;
  formHeading.textContent = eventToEdit ? "Edit event" : "Add event";
  submitButton.textContent = eventToEdit ? "Save changes" : "Add event";

  // Remove a "Custom color" choice left over from an earlier edit
  Array.from(colorInput.querySelectorAll(".custom-option")).forEach(function (option) {
    option.remove();
  });

  if (eventToEdit) {
    titleInput.value = eventToEdit.title;
    dateInput.value = eventToEdit.date;
    timeInput.value = eventToEdit.time;
    // A time box cannot show 24:00, so an event ending at midnight shows 23:59
    endInput.value = eventToEdit.end === "24:00" ? "23:59" : eventToEdit.end;
    repeatInput.value = eventToEdit.recurrence || "none";
    notesInput.value = eventToEdit.notes;

    // If the event has a color that is not in the list (from a CSV), keep it as a choice
    const hasOption = Array.from(colorInput.options).some(function (option) {
      return option.value === eventToEdit.color;
    });
    if (!hasOption) {
      const custom = document.createElement("option");
      custom.value = eventToEdit.color;
      custom.textContent = "Custom color";
      custom.className = "custom-option";
      colorInput.append(custom);
    }
    colorInput.value = eventToEdit.color;
  } else {
    titleInput.value = "";
    dateInput.value = defaultFormDate();
    timeInput.value = "05:00";
    endInput.value = "06:00";
    repeatInput.value = "none";
    notesInput.value = "";
  }

  message.textContent = "";
  formSection.hidden = false;
  formSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  titleInput.focus();
}

function closeForm() {
  formSection.hidden = true;
  editingId = null;
}

addButton.addEventListener("click", function () {
  openForm(null);
});

cancelButton.addEventListener("click", closeForm);

form.addEventListener("submit", function (submitEvent) {
  // Stop the browser from reloading the page
  submitEvent.preventDefault();

  const startMinutes = toMinutes(timeInput.value);
  // No end time means the event lasts one hour
  const endMinutes = endInput.value ? toMinutes(endInput.value) : Math.min(startMinutes + 60, 1440);

  if (endMinutes <= startMinutes) {
    message.textContent = "The end time has to be after the start time.";
    return;
  }

  const fields = {
    date: dateInput.value,
    time: fromMinutes(startMinutes),
    end: fromMinutes(endMinutes),
    title: titleInput.value.trim(),
    color: colorInput.value,
    notes: notesInput.value.trim(),
    done: false,
    recurrence: repeatInput.value,
    doneDates: [],
  };

  let verb = "Added";
  const existing = events.find(function (e) {
    return e.id === editingId;
  });

  if (existing) {
    fields.done = Boolean(existing.done);
    fields.doneDates = existing.doneDates || [];
    Object.assign(existing, fields);
    selectedId = existing.id;
    selectedDate = fields.date;
    verb = "Updated";
  } else {
    addEvent(fields);
  }

  // If the event is in a different week, jump to that week so you can see it
  const eventWeekStart = getStartOfWeek(parseDateKey(fields.date));
  const changedWeek = eventWeekStart.getTime() !== weekStart.getTime();
  weekStart = eventWeekStart;

  closeForm();
  renderWeek();
  // Keep the newly added or updated event in view, including early-morning times.
  scroller.scrollTop = Math.max(0, Math.floor(startMinutes / 60) - 2) * HOUR_H;

  // Nothing is saved to the file until you press Save
  markUnsaved();

  message.textContent =
    verb + " \u201C" + fields.title + "\u201D" + (changedWeek ? " and moved to its week." : ".");
});

renderWeek();
// Start scrolled to 7 AM so the daytime hours are in view
scroller.scrollTop = 7 * HOUR_H;
checkRememberedFile();
