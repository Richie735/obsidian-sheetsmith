# Motion

Standards for judging movement on a sheet. Read when a change touches a
transition, a gesture, or anything that moves.

> Adapted from **emilkowalski/skills** (`review-animations`, `animation-vocabulary`,
> `apple-design`), MIT licensed, Copyright (c) 2026 Emil Kowalski. Permission is
> hereby granted, free of charge, to any person obtaining a copy of this software
> and associated documentation files to deal in the Software without restriction,
> subject to the copyright notice being included. The Software is provided "as is",
> without warranty of any kind.
>
> Adapted rather than copied: the originals target React and Framer Motion, and
> this plugin is vanilla DOM inside a host app with no animation library. Vendored
> into the repository on purpose, so a clone on another machine reviews by the same
> standard (PATTERNS §1).
>
> Later additions, adapted the same way and under the same MIT terms, each
> requiring its copyright notice to be kept:
>
> - **kylezantos/design-motion-principles** (`references/anti-checklist.md`,
>   `references/motion-cookbook.md`), Copyright (c) 2026 Kyle Zantos: the
>   patterns to flag on sight in §1, and exits lighter than entrances in §3.
> - **Leonxlnx/taste-skill** (`assets/motion/motion.css`), Copyright (c) 2026
>   Leonxlnx: hover out shorter than hover in in §3, the menu intent delay in §4,
>   and press feedback under reduced motion in §8.
> - **nextlevelbuilder/ui-ux-pro-max-skill** (`data/ux-guidelines.csv` row 119),
>   Copyright (c) 2024 Next Level Builder: state never waits on a transition
>   event, in §5.

---

## 1. Should it move at all? Ask this first

Frequency decides. A control used constantly must not celebrate itself.

| How often the user meets it | Decision |
| --- | --- |
| Every few seconds (stepping a pool, cycling a ring, filling a track) | No motion, or motion so small it reads as feedback rather than animation |
| Many times a session (opening a component form, switching layouts) | Reduce hard |
| Occasional (a reset trigger firing, a confirmation) | Standard transition |
| Rare (first render of a sheet) | May carry a little delight |

**This is the rule that matters most here.** A character sheet is a control
panel: the same rings, pools and tracks are hit dozens of times in one session.
Anything that animates on every press puts a wait in front of every press, and
the sheet gets slower to use the longer the session runs. Restraint is not timidity in this project, it is the correct answer.

Valid reasons for motion: showing state changed, keeping the user oriented,
softening a jarring jump, confirming a press landed. "It would look nice" is not
one, on anything touched repeatedly.

Motion also competes with the host. A sheet lives inside someone's notes; it
should not behave more energetically than the app around it.

### Patterns to flag on sight

These are the habits generated interfaces fall into. A single deliberate use
can be fine; the finding is the pattern repeated, so each row gives the count
that makes it a finding.

| Pattern | Finding when |
| --- | --- |
| A looping pulse, glow or breathing animation on a status mark or badge | Any instance. A state is shown by a static mark, never by something that keeps moving |
| The same hover scale on different kinds of component | 3 or more component types share it with nothing to tell them apart |
| A staggered entrance on a list, table or group of cards | Any instance on a sheet. A sheet re-renders on every change to its note, so a stagger plays again each time |
| Overshoot or bounce on a utility control (select, popover, toggle, form) | Any instance. Overshoot reads as play, and these are tools |
| An entrance animation on a heading, a label or body text | Any instance. Text appears at once |
| The same fade-and-slide on every element that appears | 4 or more distinct components share identical values |

## 2. Easing

- Entering or leaving → `ease-out`
- Moving or resizing on screen → `ease-in-out`
- Hover and colour → `ease`
- Constant motion → `linear`
- Unsure → `ease-out`

**Never `ease-in` on interface.** It starts slow and delays the exact instant
the user is watching. `ease-out` at 200ms reads as faster than `ease-in` at 200ms.

CSS built-ins are weak. Stronger curves, worth reaching for when a transition
reads as flat:

```css
cubic-bezier(0.23, 1, 0.32, 1)      /* strong ease-out */
cubic-bezier(0.77, 0, 0.175, 1)     /* strong ease-in-out */
```

## 3. Duration

| Thing | Duration |
| --- | --- |
| Press feedback | 100 to 160ms |
| Popover, cell bubble | 125 to 200ms |
| Dropdown, select | 150 to 250ms |
| Modal, confirmation | 200 to 500ms |

**Motion stays under 300ms.** A colour or opacity fade is not motion and may run
longer where it is deliberately slow: judge those on whether the element still
answers the press without a wait, not against this number.

**Leaving is lighter than arriving.** An exit travels less and runs shorter than
the entrance it mirrors, because the user's attention has already moved on: a
popover that came in over 8px leaves over 4px or simply fades, and a hover that
comes in over 150ms goes out over about 120ms. An exit as large as its entrance
competes with whatever replaces it. The exception is an exit that is itself the
news, such as a deletion the user should notice.

## 4. Physicality

- **Never `scale(0)`.** Start at `0.9` to `0.97` with `opacity: 0`. Nothing real
  appears out of nothing.
- **Scale from the trigger, not the centre**, for anything anchored to a control.
  A cell popover grows out of its cell. Centred modals are the exception.
- **Press feedback** is `transform: scale(0.97)` with a 160ms `ease-out`. Subtle,
  between 0.95 and 0.98.
- **Hover-opened menus and tooltips wait, then stop waiting.** The first one
  waits about 150ms of hover before it opens, so a pointer crossing the sheet
  does not set off every menu on its path. Once one is open, its neighbours
  swap in at once, with no delay and no entrance. Set the duration and delay to
  0 but keep the properties listed, so a panel already part-way through its fade
  finishes instead of snapping. Native `title` tooltips are the host's and out
  of scope; this governs anything the plugin draws itself.

## 5. Interruptibility

The single most important structural rule.

**CSS transitions can be interrupted and retargeted mid-flight. `@keyframes`
restart from zero.** Anything a user can trigger repeatedly, or reverse, must be
a transition.

The same principle governs gestures: a value being animated has to be grabbable
at any instant, and must continue from where it currently is rather than
snapping to a start.

**State never waits for the animation.** Set the final state (the stored value,
`aria-pressed`, the class that says what is selected) at the moment of the
input, and let the transition only show it. Code that sets state in a
`transitionend` or `animationend` handler breaks when a second press interrupts
the first: the event fires late, for the wrong value, or never, because a
transition that is retargeted or removed may not fire it at all. Reduced motion
and a `display: none` ancestor also skip the event entirely.

## 6. Performance

- **Prefer `transform` and `opacity`.** They skip layout and paint. `width`,
  `height`, `padding`, `top` and `left` trigger all three.
- Where another property is animated anyway, it needs a reason in a comment
  saying why the cheap pair could not express it.
- Do not drive children's transforms through a custom property on the parent: it
  restyles every child. Set the transform on the element that moves.

## 7. Gestures

The vocabulary `src/interaction/` implements. Judge a new gesture against it.

- **Velocity, not distance.** A flick should act even if it travelled a short
  way. Compute speed over elapsed time and act on it.
- **Momentum projection.** Animate to where the gesture was going, not to where
  the finger stopped.
- **Damping at the edges.** Past a boundary, movement resists and slows rather
  than hitting an invisible wall.
- **Pointer capture** once a drag starts, so leaving the element does not drop it.
- **Ignore extra touches** after a drag begins, or the value jumps.
- **Reversible mid-motion.** The user changing their mind halfway is a normal
  input, not an edge case.

## 8. Reduced motion

`prefers-reduced-motion: reduce` means **fewer and gentler**, not none. Keep
opacity and colour transitions that aid comprehension. Remove movement and
position change. Every animated rule needs its companion block.

**A press still has to show.** Removing the `scale(0.97)` must not remove the
only sign that a press landed. Under `reduce`, swap the movement for a deeper
tone, for example a fill mixed a quarter of the way towards the background with
`color-mix`, so the control still answers the press without moving.

Anything that moves for more than 5 seconds on its own needs a way to pause it
(WCAG 2.2.2). A sheet should have nothing of the kind; if one appears, that is
the first finding.

Gate hover-triggered motion behind `@media (hover: hover) and (pointer: fine)`:
touch fires a false hover on tap.

## 9. Words to use in findings

Being precise is the difference between a finding that can be acted on and one
that cannot.

**Entrances**: fade in, slide in, scale in, pop in (with overshoot), reveal.
**Timing**: duration, delay, intent delay, stagger, orchestration,
interpolation, fill mode.
**Transforms**: translate, scale, rotate, transform origin, origin-aware.
**Between states**: crossfade, morph, layout animation, continuity transition,
direction-aware transition, accordion.
**Feel**: interruptible, velocity handoff, momentum, damping, rubber-banding,
settle.

Say "the ring's fill is not origin-aware, it scales from centre instead of from
the mark" rather than "the ring animation feels off".

## 10. Where this codebase already stands

Measured, so a review does not re-litigate settled ground:

- **Zero `@keyframes`.** Every transition in the plugin is interruptible. This is
  the rule most projects fail and this one passes outright.
- **No `ease-in` anywhere.**
- Transitions animate `background-color`, `color`, `opacity` and `width`.
- **The `width` transitions are argued in place.** The pool fill follows a scrub
  1:1 because the property is rewritten every frame, and the track's response
  deliberately refuses a stagger. Both carry their reasoning in a comment.
- **One 400ms transition**, a colour-only fade on an editor mark, explicitly
  "nothing motion-shaped".
- `src/interaction/` holds the tuned gesture constants: projection deceleration,
  throw decay, scrub resistance, hold ramp, velocity window.

**Those constants are decisions, not defaults.** They were tuned against the real
control. Do not propose new values without a specific observed failure, and never
because a general rule suggests a different number.
