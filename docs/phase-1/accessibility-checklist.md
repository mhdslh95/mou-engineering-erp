# Accessibility and interface checklist (P1-09.3)

The web app is reviewed against this list before a screen is called done. It is a checklist for a human reviewer, not an automated score: the goal is that a keyboard-only user, a screen-reader user, and a low-vision user can finish the task.

## Keyboard and focus

- [ ] Every action is reachable without a mouse, in a sensible tab order.
- [ ] The focused control is always visible; focus never disappears behind a dialog.
- [ ] Dialogs trap focus, close on `Escape`, and return focus to the control that opened them.
- [ ] No keyboard trap in tables, menus, or the editor.

## Semantics

- [ ] One `h1` per screen and headings in order; landmarks (`header`, `nav`, `main`) are present.
- [ ] Buttons are buttons, links are links, and click handlers are not attached to plain `div`s.
- [ ] Form fields have a real `label` (not only a placeholder) and `aria-describedby` for help and error text.
- [ ] Errors are announced: an error summary at the top of the form plus inline messages tied to the field.
- [ ] Icon-only buttons carry an accessible name.
- [ ] Tables use `th` with `scope`, and a caption or `aria-label`.

## Visual

- [ ] Text meets 4.5:1 contrast (3:1 for large text); state is never carried by colour alone.
- [ ] Layout survives 200% zoom and 320px width without horizontal scrolling.
- [ ] Focus indicators meet 3:1 against their background.

## Arabic and RTL

- [ ] The interface mirrors correctly in RTL: icons, chevrons, and table alignment flip; numbers and codes stay LTR.
- [ ] Mixed Arabic and Latin text does not break word order in inputs, tables, or exported files.
- [ ] Dates and amounts use one format across screens and match the Cairo timezone rules.

## Motion and time

- [ ] No animation runs longer than five seconds or cannot be paused.
- [ ] Auto-refreshing views do not steal focus or reorder content under the user.

## Evidence

Record the screen, the reviewer, and the date next to each screen that passes, and file the failures as issues rather than fixing them silently in a later slice.
