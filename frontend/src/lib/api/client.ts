import type { Role } from '$lib/auth/roles';

const BASE = '/api';

export interface User {
  id: number;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: Role;
  emailVerified: boolean;
  googleId: string | null;
}

export interface ManagedUser {
  id: number;
  displayName: string;
  email: string;
  role: Role;
}

export interface RosterPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
}

export interface PlayerStats {
  gamesPlayed: number;
  goals: number;
  mvps: number;
}

export interface Game {
  id: number;
  createdBy: number;
  date: string;
  location: string;
  format: '5v5' | '7v7' | '11v11';
  category: 'training' | 'match';
  maxPlayers: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  scoreHome: number | null;
  scoreAway: number | null;
  result: string | null;
  confirmedCount: number;
  ballCount: number;
  waitlistedCount: number;
  minPlayers: number;
  mvpWinnerName?: string | null;
  currentUserHasStats?: boolean;
  captainHomeId?: number | null;
  captainAwayId?: number | null;
  captainHomeName?: string | null;
  captainAwayName?: string | null;
}

export interface ConfirmedPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  bringingBall: boolean;
  joinedAt: string;
}

export interface WaitlistedPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  waitlistPosition: number | null;
}

export interface GameDetail extends Game {
  waitlistCount: number;
  thresholdMet: boolean;
  confirmedPlayers: ConfirmedPlayer[];
  waitlistedPlayers: WaitlistedPlayer[];
  currentUserStatus: 'confirmed' | 'waitlisted' | null;
}

export interface PlayerGoalEntry {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  goals: number;
}

export interface MvpVoteEntry {
  voterId: number;
  voterName: string;
  voteeId: number;
  voteeName: string;
}

export interface MvpWinner {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  voteCount: number;
}

export interface GameStats {
  score: { scoreHome: number | null; scoreAway: number | null; result: string | null };
  playerGoals: PlayerGoalEntry[];
  mvpVotes: MvpVoteEntry[];
  mvpWinners: MvpWinner[];
}

export interface ScoreChangeEntry {
  id: number;
  fieldChanged: string;
  oldValue: string | null;
  newValue: string;
  changedBy: number;
  displayName: string;
  createdAt: string;
}

export interface Season {
  id: number;
  name: string;
  startDate: string;
  endDate: string | null;
  createdBy: number;
  createdAt: string;
}

export interface GamesPlayedEntry {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  count: number;
}

export interface TopScorerEntry {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  totalGoals: number;
}

export interface MostMvpEntry {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  mvpCount: number;
}

export interface Rankings {
  gamesPlayed: GamesPlayedEntry[];
  topScorers: TopScorerEntry[];
  mostMvps: MostMvpEntry[];
}

export interface Schedule {
  id: number;
  dayOfWeek: number;
  time: string;
  location: string;
  format: '5v5' | '7v7' | '11v11';
  active: boolean;
  createdBy: number;
}

export interface NextScheduled {
  scheduleId: number;
  gameDate: string;
  opensAt: string;
  location: string;
  format: '5v5' | '7v7' | '11v11';
  category: 'training';
}

export interface TeamPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
}

export interface Teams {
  teamA: TeamPlayer[];
  teamB: TeamPlayer[];
}

export interface RatingPlayer {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  technique: number;
  stamina: number;
  positioning: number;
  globalRating: number;
}

export type RatingField = 'technique' | 'stamina' | 'positioning';

export interface MockPlayerCreated {
  id: number;
  displayName: string;
  email: string;
}

export interface WipeResult {
  usersDeleted: number;
  gamesDeleted: number;
  gamePlayersDeleted: number;
  playerGoalsDeleted: number;
  mvpVotesDeleted: number;
  seasonsDeleted: number;
  inviteTokensDeleted: number;
  verificationTokensDeleted: number;
  schedulesDeleted: number;
  scoreChangesDeleted: number;
}

export type SanctionLevel = 'small' | 'medium' | 'severe';

export interface Sanction {
  id: number;
  userId: number;
  level: SanctionLevel;
  points: number;
  reason: string;
  isExpulsion: boolean;
  issuedBy: number;
  banId: number | null;
  createdAt: string;
}

export interface Ban {
  id: number;
  userId: number;
  type: 'games' | 'time' | 'permanent';
  reason: string;
  startAt: string;
  gamesRequired: number | null;
  endAt: string | null;
  liftedAt: string | null;
  liftedBy: number | null;
  createdBy: number | null;
  createdAt: string;
}

export interface SanctionStatus {
  activePoints: number;
  isBanned: boolean;
  isExpelled: boolean;
  currentBan: Ban | null;
  gamesRemaining: number;
}

export interface UserSanctions {
  sanctions: Sanction[];
  bans: Ban[];
  activePoints: number;
  lifetimePoints: number;
  timesBanned: number;
}

export interface SanctionOverviewRow {
  id: number;
  displayName: string;
  avatarUrl: string | null;
  activePoints: number;
  isBanned: boolean;
  isExpelled: boolean;
  banType: string | null;
  bannedUntil: string | null;
  gamesRemaining: number;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.status === 401 ? 'Unauthorized' : 'Request failed' }));
    throw new Error(error.message);
  }

  // Handle 204 No Content
  if (res.status === 204) {
    return undefined as T;
  }

  return res.json();
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    apiFetch<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (data: { email: string; password: string; displayName: string; inviteToken?: string }) =>
    apiFetch<{ message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () =>
    apiFetch<void>('/auth/logout', { method: 'POST' }),

  deleteAccount: () =>
    apiFetch<{ message: string }>('/auth/account', { method: 'DELETE' }),

  getMe: () =>
    apiFetch<User>('/auth/me'),

  verifyEmail: (token: string) =>
    apiFetch<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  requestPasswordReset: (email: string) =>
    apiFetch<{ message: string }>('/auth/request-reset', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resendVerification: (email: string) =>
    apiFetch<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    apiFetch<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),

  // Games
  getGames: (status: 'upcoming' | 'past') =>
    apiFetch<Game[]>(`/games?status=${status}`),

  getGame: (id: number) =>
    apiFetch<GameDetail>(`/games/${id}`),

  // Roster
  joinGame: (id: number) =>
    apiFetch<{ status: string; position?: number }>(`/games/${id}/join`, { method: 'POST' }),

  leaveGame: (id: number) =>
    apiFetch<void>(`/games/${id}/leave`, { method: 'DELETE' }),

  toggleBall: (id: number, bringing: boolean) =>
    apiFetch<void>(`/games/${id}/ball`, {
      method: 'PATCH',
      body: JSON.stringify({ bringingBall: bringing }),
    }),

  // Admin - Game management
  createGame: (data: { date: string; location: string; format: string; category: string; maxPlayers: number }) =>
    apiFetch<Game>('/games', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateGame: (id: number, data: Partial<{ date: string; location: string; format: string; category: string; maxPlayers: number }>) =>
    apiFetch<Game>(`/games/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  cancelGame: (id: number) =>
    apiFetch<Game>(`/games/${id}`, {
      method: 'DELETE',
    }),

  // Invite
  generateInvite: () =>
    apiFetch<{ inviteUrl: string; token: string; expiresAt: string }>('/invite/generate', {
      method: 'POST',
    }),

  // Settings
  getNotificationSettings: () =>
    apiFetch<{ emailNotifications: boolean }>('/settings/notifications'),

  updateNotificationSettings: (emailNotifications: boolean) =>
    apiFetch<{ emailNotifications: boolean }>('/settings/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ emailNotifications }),
    }),

  // Unsubscribe (no auth needed -- uses token)
  unsubscribe: (token: string) =>
    apiFetch<{ message: string }>(`/settings/unsubscribe?token=${token}`),

  // Stats
  submitScore: (gameId: number, scoreHome: number, scoreAway: number) =>
    apiFetch<Game>(`/games/${gameId}/score`, {
      method: 'POST',
      body: JSON.stringify({ scoreHome, scoreAway }),
    }),

  getScoreHistory: (gameId: number) =>
    apiFetch<ScoreChangeEntry[]>(`/games/${gameId}/score-history`),

  submitGoals: (gameId: number, goals: number) =>
    apiFetch<{ id: number; gameId: number; userId: number; goals: number }>(`/games/${gameId}/goals`, {
      method: 'POST',
      body: JSON.stringify({ goals }),
    }),

  adminEditGoals: (gameId: number, userId: number, goals: number) =>
    apiFetch<{ id: number; gameId: number; userId: number; goals: number }>(`/games/${gameId}/goals/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ goals }),
    }),

  castMvpVote: (gameId: number, voteeId: number) =>
    apiFetch<{ id: number; gameId: number; voterId: number; voteeId: number }>(`/games/${gameId}/mvp-vote`, {
      method: 'POST',
      body: JSON.stringify({ voteeId }),
    }),

  getGameStats: (gameId: number) =>
    apiFetch<GameStats>(`/games/${gameId}/stats`),

  // Rankings
  getRankings: (season: 'all' | number = 'all') =>
    apiFetch<Rankings>(`/rankings?season=${season}`),

  getSeasons: () =>
    apiFetch<Season[]>('/seasons'),

  createSeason: (name: string, startDate: string) =>
    apiFetch<Season>('/seasons', {
      method: 'POST',
      body: JSON.stringify({ name, startDate }),
    }),

  // Schedule
  getSchedules: () =>
    apiFetch<Schedule[]>('/schedule'),

  getNextScheduled: () =>
    apiFetch<NextScheduled[]>('/schedule/next'),

  createSchedule: (data: { dayOfWeek: number; time: string; location: string; format: string; active: boolean }) =>
    apiFetch<Schedule>('/schedule', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateSchedule: (id: number, data: { dayOfWeek: number; time: string; location: string; format: string; active: boolean }) =>
    apiFetch<Schedule>(`/schedule/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteSchedule: (id: number) =>
    apiFetch<void>(`/schedule/${id}`, { method: 'DELETE' }),

  // Teams
  getTeams: (gameId: number) =>
    apiFetch<Teams>(`/games/${gameId}/teams`),

  generateTeams: (gameId: number, mode: 'random' | 'balanced') =>
    apiFetch<{ teamA: number[]; teamB: number[] }>(`/games/${gameId}/teams`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  swapTeamPlayers: (gameId: number, playerIdA: number, playerIdB: number) =>
    apiFetch<{ success: boolean }>(`/games/${gameId}/teams/swap`, {
      method: 'POST',
      body: JSON.stringify({ playerIdA, playerIdB }),
    }),

  // Admin - Players
  getPlayers: () =>
    apiFetch<{ id: number; displayName: string; avatarUrl: string | null }[]>('/admin/players'),

  addPlayerToGame: (gameId: number, userId: number) =>
    apiFetch<{ status: string; displayName: string; position?: number }>(`/admin/games/${gameId}/add-player`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  removePlayerFromGame: (gameId: number, userId: number) =>
    apiFetch<{ message: string; displayName: string | null }>(`/admin/games/${gameId}/players/${userId}`, {
      method: 'DELETE',
    }),

  // Admin management (owner only)
  getManagedUsers: () =>
    apiFetch<ManagedUser[]>('/admin/users'),

  promoteUser: (userId: number) =>
    apiFetch<{ message: string }>(`/admin/promote/${userId}`, { method: 'POST' }),

  demoteUser: (userId: number) =>
    apiFetch<{ message: string }>(`/admin/demote/${userId}`, { method: 'POST' }),

  // Owner only. Returns which action was taken: 'deleted' when the row was
  // removed outright, 'anonymized' when match history forced it to be kept.
  deleteUser: (userId: number, reason: string) =>
    apiFetch<{ method: 'deleted' | 'anonymized'; message: string }>(`/admin/users/${userId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  // Ratings (admin)
  getRatings: () =>
    apiFetch<RatingPlayer[]>('/admin/ratings'),

  updateRating: (userId: number, field: RatingField, value: number) =>
    apiFetch<RatingPlayer>(`/admin/ratings/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ [field]: value }),
    }),

  createMockPlayer: (displayName: string) =>
    apiFetch<MockPlayerCreated>('/admin/mock/player', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    }),

  wipeMockData: () =>
    apiFetch<WipeResult>('/admin/mock/wipe', {
      method: 'POST',
    }),

  // Players
  getRoster: () =>
    apiFetch<RosterPlayer[]>('/players'),

  getPlayerStats: (userId: number, season: string = 'all') =>
    apiFetch<PlayerStats>(`/players/${userId}/stats?season=${encodeURIComponent(season)}`),

  // Sanctions
  getMySanctions: () =>
    apiFetch<UserSanctions & { status: SanctionStatus }>('/sanctions/me'),

  getSanctionsOverview: () =>
    apiFetch<SanctionOverviewRow[]>('/sanctions/admin/overview'),

  getUserSanctions: (userId: number) =>
    apiFetch<UserSanctions & { status: SanctionStatus }>(`/sanctions/admin/user/${userId}`),

  issueSanction: (userId: number, data: { level: SanctionLevel; reason: string; isExpulsion: boolean }) =>
    apiFetch<Sanction>(`/sanctions/admin/user/${userId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteSanction: (id: number) =>
    apiFetch<void>(`/sanctions/admin/${id}`, { method: 'DELETE' }),

  liftBan: (banId: number) =>
    apiFetch<Ban>(`/sanctions/admin/ban/${banId}/lift`, {
      method: 'POST',
    }),
};
