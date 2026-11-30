# SPEC · Layout Usage Meter launch film

GOAL:    an email designer sees their own habit (seven of ten sends on one layout), then sees the Island catch it and swap it, and wants it on their Mac.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    60 s x 30 = 1800 frames. Narrated: the voice is the clock (8 lines, Kokoro am_michael, local).
LOOK:    ground #f5f5f7, canvas #e6e6ea, ink #1d1d1f, muted #6e6e73. Family colours from the product: Hero #0a84ff, Grid #5e5ce6, Story #30b158, Proof #ff375f.
         Amber #ff9f0a means "repeat / over" and nothing else. Desktop wallpaper = the landing page's own (#c9d6e8 → #e8e2d6 → #d9c8bd).
         Display: Inter 700, 96–150 px, -3% tracking. UI: the product's own CSS (island.css), shown at 1.45–2.3x.
         Material: the Island's Liquid Glass, as shipped.
OBJECTS: real UI only: the Island's DOM captured from island.js in four states (rest/peek/open, focus 1/6, focus 2/6, preview, applied),
         the Figma canvas of real sample emails (28-send library), the landing page screenshot, island.js source for the code beat.
DATA:    only the sample library's real numbers: 7 of last 10 on one layout (28 sends); in the 20-send Island: 9 of 30 fresh, 3 over, Hero 6/3, swap Hero → Image in email 15.
MOTION:  arrivals expo.out 0.5–0.7 s; camera power2.inOut 0.6–0.8 s; exits power3.in 0.25 s; Island morph 0.5 s cubic-bezier(.32,.72,0,1) on width, height and radius together, contents cross-fade after 0.14 s;
         title words blur 8→0 in 0.15 s, 0.07 s apart; cursor 0.6–0.9 s power3.inOut with a 0.1 s press.
SHOTS:   S1 0–7 hook: canvas of the last 10 sends; amber rings land on the 7 repeats with ×1…×7, "7 / 10" lands.
         S2 7–14.8 tension: "Nobody decides to do that" → the same email dealt onto a pile, one deadline at a time → an inbox of identical sends.
         S3 14.8–21 reveal: icon springs in, wordmark wipes, then the Mac desktop rises; the pill drops in under the menu bar.
         S4 21–29.2 punch-in on the pill; cursor hovers; Peek opens; the "used 6× · limit 3" row lights.
         S5 29.2–35.6 click "See all"; Open morph; Hero 6/3 amber, list scrolls to fresh, credit-back line.
         S6 35.6–44.6 tap Hero: canvas dims, 6 matches ring up; › steps; Image previews dashed; Apply swap; toast.
         S7 44.6–52 Mac + browser side by side; "Nothing is uploaded"; island.js source scrolls with MIT.
         S8 52–60 end card: ring draws, wordmark, "Free on GitHub", the repo URL; holds 2.5 s.
BANNED:  dark void; glow or particles; purple/blue gradients; everything fading up; three cards in a row; logo docked in a corner;
         titles drifting after landing; tilted 3D UI; any number not in DATA; breathing loops.
QA:      0.0, 4.5, 10.5, 13.5, 17.8, 20.5, 24.5, 31.0, 37.5, 41.0, 43.0, 47.0, 50.0, 55.5, 59.5.
