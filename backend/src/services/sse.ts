import { EventEmitter } from 'events';
import { Request, Response } from 'express';

// Event emitter for roster updates per game
export const gameEventEmitter = new EventEmitter();

// Increase max listeners since each connected client adds a listener
gameEventEmitter.setMaxListeners(100);

/**
 * SSE handler middleware for GET /api/games/:id/events.
 * Keeps connection open and pushes roster updates to the client.
 */
export function sseHandler(req: Request, res: Response) {
  const gameId = req.params.id;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });

  // Send initial connection confirmation
  res.write(`data: ${JSON.stringify({ type: 'connected', gameId })}\n\n`);

  const sendEvent = (data: unknown) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Listen for roster updates for this game
  gameEventEmitter.on(`roster:${gameId}`, sendEvent);

  // Clean up on client disconnect
  req.on('close', () => {
    gameEventEmitter.off(`roster:${gameId}`, sendEvent);
  });
}

/**
 * Broadcast a roster update event to all connected clients for a game.
 */
export function broadcastRosterUpdate(gameId: number | string, rosterData: any) {
  gameEventEmitter.emit(`roster:${gameId}`, {
    type: 'roster_update',
    gameId,
    ...rosterData,
  });
}
