---
created: 2026-03-22T11:25:56.640Z
title: Admin add players to games on their behalf
area: api
files:
  - backend/src/routes/games.ts
  - frontend/src/routes/games/[id]/+page.svelte
---

## Problem

Registered players who are busy may not confirm their attendance to a game themselves. Admins need a way to add confirmed players to a game on their behalf, so the roster stays accurate even when players can't self-manage.

## Solution

- Add an admin-only endpoint (e.g., POST /api/games/:id/players/:playerId) that adds a registered player to a game
- Add UI in the game detail page (admin view) with a player picker to select and add players
- Reuse existing game participation logic, just bypass the "self only" restriction for admins
