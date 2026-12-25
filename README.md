# Patient Zero Day

A co-op cyber outbreak game for the Board tabletop console (board.fun). Two to four players are the incident response team, trying to eradicate four attacks before the company goes down.

## Play it
1. `npm install`
2. Download the Board Arcade Piece Set Model from https://dev.board.fun and save it here as `model.tflite`
3. `npm run pack` makes `patient-zero.webapp.zip`
4. On the Board: Settings > System > Pair a computer > Show pairing code. On the same Wi-Fi, open `http://<board address>:8843/`, enter the code and pick the zip.

`npm run preview` plays it by mouse at http://localhost:8792. Keep `board.config.json`: its id ties the saves on a Board to this game.

Any Arcade piece works: set one on your seat at the start and the game remembers it.

## Code
- `src/engine.js`: all the rules, no screen code. `src/map.js`: the network.
- `src/main.js`: the table, turns, crisis rounds, robots and fingers. `src/device.js`: Board saves, menu and pieces.
- `npm test` checks the rules over 4,000 games and plays the table in Chrome (set `CHROME` to your browser's path). `npm run balance` shows how often a simple computer team wins.

## Piece Finder
A small Board app that shows the ID of each piece you set down, used to decide which piece plays which role.

`npm run pieces` makes `piece-finder.webapp.zip`.
