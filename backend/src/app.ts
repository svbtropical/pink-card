import express from 'express';
import session from 'express-session';
import passport from 'passport';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { configurePassport } from './config/passport.js';
import { authRouter } from './routes/auth.js';
import { inviteRouter } from './routes/invite.js';
import { adminRouter } from './routes/admin.js';
import { gamesRouter } from './routes/games.js';
import { rosterRouter } from './routes/roster.js';
import { settingsRouter } from './routes/settings.js';
import { statsRouter } from './routes/stats.js';
import { rankingsRouter } from './routes/rankings.js';
import { scheduleRouter } from './routes/schedule.js';
import { teamsRouter } from './routes/teams.js';
import { mockRouter } from './routes/mock.js';
import { sanctionsRouter } from './routes/sanctions.js';
import { playersRouter } from './routes/players.js';
import { isAuthenticated } from './middleware/auth.js';

const app = express();

// ESM has no __dirname; derive it for serving the built frontend below.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Trust the reverse proxy (Cloudflare Tunnel / nginx) so `secure` cookies are
// sent and req.protocol reflects the original HTTPS request. Harmless locally.
app.set('trust proxy', 1);

// Security headers. The default CSP blocks inline scripts (which SvelteKit's
// hydration bootstrap needs) and external images (Gravatar / Google avatars),
// so we relax those directives. A stricter, nonce/hash-based CSP can be added
// later via SvelteKit's kit.csp config.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"], // SvelteKit inline bootstrap
        styleSrc: ["'self'", "'unsafe-inline'"], // Tailwind / inline styles
        imgSrc: ["'self'", 'data:', 'https:'], // Gravatar, Google avatars
        connectSrc: ["'self'"], // API + SSE, same-origin
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
      },
    },
  }),
);

// CORS configuration
app.use(cors({
  origin: env.NODE_ENV === 'development' ? env.FRONTEND_URL : false,
  credentials: true,
}));

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Session configuration (MemoryStore for dev — swap for persistent store in production)
app.use(session({
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
  },
}));

// Passport initialization
configurePassport(passport);
app.use(passport.initialize());
app.use(passport.session());

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Auth routes
app.use('/api/auth', authRouter);
app.use('/api/invite', inviteRouter);
app.use('/api/admin', adminRouter);
app.use('/api/admin/mock', mockRouter);

// Game management routes
app.use('/api/games', gamesRouter);

// Roster routes (nested under /api/games/:id/...)
app.use('/api/games', rosterRouter);

// Stats routes (score entry, goals, MVP voting)
app.use('/api/games', statsRouter);

// Team generation routes (nested under /api/games/:id/teams)
app.use('/api/games', teamsRouter);

// Rankings and season routes
app.use('/api', rankingsRouter);

// Player roster + per-player stats routes
app.use('/api/players', playersRouter);

// Schedule routes (recurring game schedule)
app.use('/api/schedule', isAuthenticated, scheduleRouter);

// Settings routes (notification preferences + unsubscribe)
app.use('/api/settings', settingsRouter);

// Sanctions routes (admin + self)
app.use('/api/sanctions', sanctionsRouter);

// Serve SPA static files in production
if (env.NODE_ENV === 'production') {
  const frontendPath = path.join(__dirname, '../../frontend/build');
  app.use(express.static(frontendPath));
  // SPA fallback: serve index.html for non-API GET requests (Express 5 no
  // longer accepts a bare '*' route, and we must not swallow /api 404s).
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendPath, 'index.html'));
  });
}

export { app };
