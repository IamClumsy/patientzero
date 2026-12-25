# Patient Zero Day

A co-op cyber outbreak game for the Board tabletop console (board.fun). Two to four players are the incident response team, trying to eradicate four attacks before the company goes down. In design; no game code yet.

## Piece Finder
A small Board app that shows the ID of each piece you set down, used to decide which piece plays which role.

1. `npm install`
2. Download the Board Arcade Piece Set Model from https://dev.board.fun and save it here as `model.tflite`
3. `npm run pieces` makes `piece-finder.webapp.zip`
4. On the Board: Settings > System > Pair a computer > Show pairing code. On the same Wi-Fi, open `http://<board address>:8843/`, enter the code and pick the zip.
