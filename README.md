# CourtCraft — 5v5 Half-Court Basketball Tactical Simulator

A fast, pure-frontend web application for designing, teaching, and simulating 5v5 half-court basketball plays.

## Features

- **Multi-Standard Court Geometry**: Switch seamlessly between **FIBA**, **NBA**, **NCAA**, **High School (NFHS)**, **FIBA 3x3**, or **Custom** dimensions, with accurate 3-point arcs, corner distances, and paint sizes (Meters & Feet supported).
- **Works on Any Screen**: Desktop keeps the settings panel beside the court; on phones and tablets it folds away and opens when you tap a player or a tab, in portrait or landscape.
- **Direct Mouse & Touch Controls**: Powered by Pointer Events — drag any player directly on the court, click to assign offensive tasks or defensive matchups, and sketch run routes, screens, or scripted passes.
- **Multi-Step Chained Actions → Read & React**: Chain unlimited sequential steps (e.g. *Screen → Pop & Catch Lead Pass → Dribble → Pass → Re-Screen*) on the bottom timeline with per-player start delays and automatic position/ball inheritance, then seamlessly transition into autonomous Read & React basketball.
- **Scripted Shots**: Tap a player with the Shoot tool to have them catch and shoot, or drag them to the spot they shoot from. The pass is added for you, and the odds depend on the shooter, the spot and how open the play gets them.
- **Two-Player Match**: Pass one phone back and forth. One draws up a play, the other sets the defense seeing only the formation and player types. Watch it run, then see what the matchup is worth over 100 simulated possessions.
- **Match by Link**: Play the same match at a distance. The whole match travels in the link, so there is no server or sign-up: defend, watch, draw your attack, send the link back.
- **Special Defensive Orders**: Double a player, deny them the ball, or leave them open. Weight and strength decide whether a defender in the way stops a run.
- **Defensive Schemes & Screen Coverages**: Test plays against **Man-to-Man** (with **Drop**, **Switch**, **Fight Over**, **Go Under**, and **Hard Hedge** screen coverages), **2-3 Zone**, **3-2 Zone**, and **Box-and-1**.
- **Player Types**: Sharpshooter, slasher, playmaker, mid-range scorer and inside finisher on offense; lockdown defender, ball hawk and rim protector on defense. Each plays differently, not just better, and every slider stays adjustable.
- **Player Traits**: Speed, three-point and mid-range shooting, finishing, passing, handling, and defense, plus shot priority (how much teammates look for a player) and shot tendency (pass first or shoot first), drive tendency, and defensive pressure, help and gambling for steals. They drive each player's shoot / pass / drive choices in Read & React, with a 24-second shot clock and steals.
- **Built-in Playbook & Coaching Mode**: Includes classic presets (Spread PnR, Horns, 5-Out Motion, 2-3 Zone Buster, Blank Sandbox), step-by-step coaching notes, single-step playback, and JSON import/export.

## Quick Start

```bash
npm install
npm run dev
npm test
```

## Tech Stack

- **React 19 + TypeScript + Vite**
- **HTML5 Canvas 2D** (60fps HiDPI court & animation renderer)
- **Zustand** (state management)
- **Tailwind CSS v4**
