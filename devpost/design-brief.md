---
status: draft
---

# Design brief: Someone's Ceiling

Your floor is someone's ceiling.

## The one spatial moment
You are standing in your own living room at night, looking down at the floor. You let go of a toy. A ring of sound spreads out from where it lands, and only where that sound reaches, the floor turns to glass: there is a bedroom under you, and a girl asleep in it. She sits up. Her lamp comes on.

## Why it belongs on glasses
- Uses: draws in the world (the room below sits at real size, 255 cm under your real floor), shares your view (you look down at the floor you are actually walking on), leaves your body free (walking is the input).
- Why it's better than the phone or laptop version: the thing you learn is how you walk. You cannot learn that by holding a phone, and a drawing of a floor plan is not the floor under your feet.

## Product or overlay
- Type: overlay on your own floor.
- What the real version would sense: where your floor is, and where you are standing.
- Stand-in for the preview: the preview room's floor is taken as y = 0 with eye height 160 cm. The toy and the mat are virtual objects you can grab.
- What it does not sense: how hard your foot lands. The Lens only knows how fast you move, and says so.

## Where things live
All sizes in centimeters. Eye height 160, forward is -z.
- Where the user is looking during the main task: down at the floor, 40 to 50 degrees below level.
- Floor of the room below: y -255.
- Her bed: centered at x -10, z -240, 196 x 104.
- Toy car: 18 long, picked up to 45 high, dropped at x 0, z -215.
- Play mat: 130 x 96. Stays at x 0, z -215, also for the walks.
- The walk: from (0, 0) over the mat to (80, -370), then the same way back. She is under your feet on the way, so you see her when you turn round, not while you walk.
- Text: one line at a time, two lines at most, no panel behind it, standing just above the floor behind the thing it is about.
- Words during the walks: 215 cm from you toward the bed, 44 high, placed once when they appear.
- Again button: 32 x 12 pill, 150 cm from you toward the bed and 42 to the right, 7 high.

## Hands and input
- Toy: pinch to grab, let go to drop.
- Mat: pinch and drag across the floor.
- Again: pinch.
- Walking: your body (keyboard in the preview). A step is counted every 62 cm.
- Voice: none.
- Targets are big and highlight when aimed at (default).

## When things show
- Quiet: nothing. Only your real floor.
- Room below: shows only where a sound has just passed, then fades.
- The girl: a faint sleeping outline after a soft sound; awake, brighter, with her lamp on, after a loud one.
- Footprints: large orange ring for a loud step, small green ring for a soft one.
- Out of view: if she wakes while you are looking elsewhere, her lamp's glow leaks in from that edge of your view, and you hear her from that side.
- No meter, no score, no decibel number.

## The sequence
1. Someone sleeps below.
2. Pick up the toy. "Let go."
3. Bare floor: she wakes. "You woke her."
4. "Drag the mat."
5. Same toy, on the mat: she sleeps on. "Still asleep."
6. "Walk over the mat. / Then look back." At a normal pace she is awake by the fifth step. You turn round and see your prints and her. "You woke her." "Mats stop toys. / Not feet."
7. "Go back. / Slower." Six slow steps, then "Look back." She is still asleep. "She slept through it."

## Done criteria
Each one can be checked in Lens Studio's preview.
1. With no sound, nothing is drawn below the floor.
2. Dropping the toy on the bare floor sends out a ring, reveals the room below, and wakes her.
3. Dropping the same toy on the mat does not wake her.
4. Walking over the mat at about 113 cm per second wakes her by the fifth step.
5. Walking the same path at about 55 cm per second does not wake her.

## Out of scope
- Measuring real sound or real decibels.
- Knowing who lives below, or recording anyone. The girl is a line drawing of an invented person.
- Two people using it together.

## Risks and open questions
- The bed is about 5 m from your eyes, further than the 0.6 to 1.6 m that is comfortable for main content. It is large and made of thick lines. Feel unproven without glasses.
- Looking down for long stretches may tire the neck. Text sits a little further out to bring the head up between tasks. Feel unproven.
- How loud things are is a model we chose. Only the mat's effect comes from measurements: on a Korean heated floor, three mats cut light impacts by about 23 to 27 dB and heavy impacts (a rubber ball) by about 1 to 4 dB (values read from figure 3 of https://dael.euracoustics.org/confs/fa2025/data/articles/000618.pdf).

## A decision we reversed
The first plan said the mat protects her from everything. Then we read the measurements above. A mat stops the knock of a toy but barely helps with a heavy thud. The study used a rubber ball, not feet; treating a footstep as a heavy thud is our choice. So the middle of the Lens was turned around: the mat works, and then you walk on it and she wakes up anyway.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.
