# Someone's Ceiling

**Your floor is someone's ceiling.**

A Lens for SPECS, for people who live above other people. Drop a toy and the floor turns to glass where the sound passes: there is a girl asleep in the room below, and you just woke her. Put a mat down and the toy stops mattering. Then walk across that same mat, and she wakes up anyway. You see it when you turn round: your prints on the mat, and her, awake. Walk back slowly, and she sleeps.

Mats stop toys. Not feet. The only thing that helps with feet is how you walk.

## How it works

- Nothing is drawn until you make a sound. The room below appears only where the sound has reached, then fades.
- The result is a person, not a number. She sleeps, or she sits up and her lamp comes on.
- Walking is the input. The Lens counts a step every 62 cm and takes your speed as its loudness. It cannot feel how hard your foot lands.

## What is measured and what is not

The loudness values are ones we chose, not decibels. The mat's effect comes from measurements: on a Korean heated floor, three mats cut light impacts by about 23 to 27 dB and heavy impacts (a rubber ball) by about 1 to 4 dB. We read those ranges from figure 3 of [this Forum Acusticum 2025 paper](https://dael.euracoustics.org/confs/fa2025/data/articles/000618.pdf).

The girl is a line drawing of an invented person. The Lens does not listen, record, or know who lives below you.

## Run it

1. Open `SomeonesCeiling.esproj` in Lens Studio 5.26 or later.
2. Use the SPECS preview in Interactive mode. The mouse is your hand: press to pinch.

The rules for what wakes her live in `Assets/Scripts/SleepModel.ts` and run without Lens Studio:

```
node --test "tests/*.test.mjs"
```

The plan is in [`devpost/design-brief.md`](devpost/design-brief.md).

## Made with

Lens Studio, Snap's CLAD plugin and the Lens Studio MCP, the Devpost Learn skill pack, InteractionKit and UIKit. Started on December 28, 2026.
