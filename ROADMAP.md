# Roadmap: College Week Planner

Each milestone ends with something you can open in a browser and test.

## Milestone 1: Static week view (smallest working version)
Open `index.html` and see a 7-day week grid with a few hard-coded sample events.

- [ ] Create `index.html`, `style.css`, and `app.js`
- [ ] Show 7 columns labeled with the days of the current week and their dates
- [ ] Display a few sample events (title, time, color) in the right day columns

**Test:** Open the page. You see this week's days, and the sample events appear on the correct days with their colors.

## Milestone 2: Add events
Add your own events through a form and see them appear in the week view.

- [ ] Add an "Add event" form with title, date, time, color, and notes
- [ ] Keep events in a JavaScript array and re-draw the week when one is added
- [ ] Show notes when you click an event

**Test:** Add a class for Tuesday at 10:00 in blue. It shows up in Tuesday's column right away, and clicking it shows the notes.

## Milestone 3: Save and load with CSV
Your events survive closing the browser.

- [ ] "Export CSV" button that downloads all events as a `.csv` file
- [ ] "Import CSV" button that loads a `.csv` file and replaces the current events
- [ ] Handle commas and empty notes in the CSV without breaking

**Test:** Add events, export, refresh the page (events disappear), import the file, and your events are back exactly as they were.

## Milestone 4: Week navigation and polish
Make it comfortable to use for real planning.

- [ ] Previous week / next week buttons and a "This week" button
- [ ] Events sorted by time within each day
- [ ] Basic styling cleanup so it is readable on your laptop screen

**Test:** Move forward two weeks, add an event, jump back to this week, and import/export still works.

## After version one
Up-next list, single-day focus, custom activity types with icons, and edit/delete (see `plan.md`).
