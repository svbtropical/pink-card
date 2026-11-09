<script lang="ts">
  import { page } from '$app/stores';
  import { api, type GameDetail, type GameStats, type Teams, type ConfirmedPlayer, type WaitlistedPlayer } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { showToast } from '$lib/components/Toast.svelte';
  import ProgressBar from '$lib/components/ProgressBar.svelte';
  import RosterList from '$lib/components/RosterList.svelte';
  import PostGameDetail from '$lib/components/PostGameDetail.svelte';
  import TeamDisplay from '$lib/components/TeamDisplay.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { formatGameDate, formatFormat, formatCategory, getMinPlayers, formatShortDate } from '$lib/utils/format';
  import { teamsOutOfSync } from '$lib/teams/sync';
  import { buildTeamsMessage, formatTeamsDate } from '$lib/share/teamsText';
  import { whatsappShareUrl } from '$lib/share/whatsapp';
  import { teamLabel } from '$lib/teams/names';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  let gameId = $derived(parseInt($page.params.id ?? '0', 10));
  let game = $state<GameDetail | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let actionLoading = $state(false);
  let bringingBall = $state(false);
  let showCancelDialog = $state(false);
  let gameStats = $state<GameStats | null>(null);
  let statsLoading = $state(false);
  let teams = $state<Teams | null>(null);
  let teamsLoading = $state(false);
  let showGenMenu = $state(false);
  let generatingTeams = $state(false);
  let showAddPlayer = $state(false);
  let allPlayers = $state<{ id: number; displayName: string; avatarUrl: string | null }[]>([]);
  let addPlayerSearch = $state('');
  let addingPlayerId = $state<number | null>(null);
  let playerToRemove = $state<{ id: number; displayName: string } | null>(null);
  let removingPlayerId = $state<number | null>(null);
  // Which of the two views is showing once teams exist. Teams by default --
  // the roster is the view you switch to in order to fix the line-up.
  let rosterView = $state<'teams' | 'list'>('teams');

  // Derived game state
  let isPast = $derived(game ? (game.status === 'completed' || game.status === 'cancelled' || new Date(game.date) < new Date()) : false);
  let userStatus = $derived(game?.currentUserStatus ?? null);
  let isConfirmed = $derived(userStatus === 'confirmed');
  let isWaitlisted = $derived(userStatus === 'waitlisted');
  let isJoined = $derived(isConfirmed || isWaitlisted);
  let isFull = $derived(game ? game.confirmedCount >= game.maxPlayers : false);
  let waitlistPosition = $derived(() => {
    if (!game || !authStore.user || !isWaitlisted) return null;
    const entry = game.waitlistedPlayers.find(p => p.id === authStore.user!.id);
    return entry?.waitlistPosition ?? null;
  });
  let ballCount = $derived(game ? game.confirmedPlayers.filter(p => p.bringingBall).length : 0);
  let ballBringerIds = $derived(new Set(game ? game.confirmedPlayers.filter(p => p.bringingBall).map(p => p.id) : []));
  let hasTeams = $derived(teams && teams.teamA.length > 0);
  let teamAName = $derived(teamLabel(game?.captainHomeName, 'A'));
  let teamBName = $derived(teamLabel(game?.captainAwayName, 'B'));
  let shareUrl = $derived.by(() => {
    if (!game || !teams) return null;
    const member = (p: { id: number; displayName: string }) => ({ id: p.id, displayName: p.displayName });
    return whatsappShareUrl(
      buildTeamsMessage({
        categoryLabel: formatCategory(game.category),
        dateLabel: formatTeamsDate(game.date),
        location: game.location,
        format: game.format,
        teamAName,
        teamBName,
        teamA: teams.teamA.map(member),
        teamB: teams.teamB.map(member),
        captainAId: game.captainHomeId ?? null,
        captainBId: game.captainAwayId ?? null,
        ballBringers: game.confirmedPlayers.filter((p) => p.bringingBall).map((p) => p.displayName),
        // Served from whatever host the app is on, so this is the real domain
        // in production rather than a hardcoded one.
        gameUrl: `${window.location.origin}/games/${game.id}`,
      })
    );
  });
  let teamsStale = $derived(
    teams ? teamsOutOfSync(game?.confirmedPlayers.length ?? 0, teams.teamA.length, teams.teamB.length) : false
  );
  let canGenerate = $derived(game ? game.confirmedPlayers.length >= 4 : false);

  // Score display
  let hasScore = $derived(game ? game.scoreHome !== null && game.scoreAway !== null : false);
  let resultBadge = $derived(() => {
    if (!game?.result) return null;
    switch (game.result) {
      case 'W': return { text: 'Victoria', color: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400' };
      case 'D': return { text: 'Empate', color: 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300' };
      case 'L': return { text: 'Derrota', color: 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400' };
      default: return null;
    }
  });

  // Players already in the game (for filtering the add-player list)
  let existingPlayerIds = $derived(new Set([
    ...(game?.confirmedPlayers.map(p => p.id) ?? []),
    ...(game?.waitlistedPlayers.map(p => p.id) ?? []),
  ]));

  let filteredPlayers = $derived(
    allPlayers
      .filter(p => !existingPlayerIds.has(p.id))
      .filter(p => addPlayerSearch === '' || p.displayName.toLowerCase().includes(addPlayerSearch.toLowerCase()))
  );

  async function handleOpenAddPlayer() {
    showAddPlayer = true;
    addPlayerSearch = '';
    try {
      allPlayers = await api.getPlayers();
    } catch {
      showToast('Error al cargar jugadores', 'error');
    }
  }

  async function handleAddPlayer(userId: number) {
    addingPlayerId = userId;
    try {
      const result = await api.addPlayerToGame(gameId, userId);
      showToast(`${result.displayName} agregado${result.status === 'waitlisted' ? ' a lista de espera' : ''}`, 'success');
      await refreshGameData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al agregar jugador', 'error');
    } finally {
      addingPlayerId = null;
    }
  }

  async function handleRemovePlayer() {
    if (!playerToRemove) return;
    const player = playerToRemove;
    playerToRemove = null;
    removingPlayerId = player.id;
    try {
      await api.removePlayerFromGame(gameId, player.id);
      showToast(`${player.displayName} ya no está en el partido`, 'success');
      await refreshGameData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al quitar jugador', 'error');
    } finally {
      removingPlayerId = null;
    }
  }

  async function loadGame() {
    loading = true;
    error = null;
    try {
      game = await api.getGame(gameId);
      // Set initial ball state from current user's roster entry
      if (authStore.user && game.confirmedPlayers) {
        const myEntry = game.confirmedPlayers.find(p => p.id === authStore.user!.id);
        bringingBall = myEntry?.bringingBall ?? false;
      }
      // Fetch stats for past games
      if (game.status === 'completed' || game.status === 'cancelled') {
        loadStats();
      }
      // Fetch teams
      loadTeams();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo cargar el partido';
    } finally {
      loading = false;
    }
  }

  async function loadTeams() {
    teamsLoading = true;
    try {
      teams = await api.getTeams(gameId);
    } catch {
      teams = null;
    } finally {
      teamsLoading = false;
    }
  }

  async function handleGenerateTeams(mode: 'random' | 'balanced') {
    generatingTeams = true;
    showGenMenu = false;
    try {
      await api.generateTeams(gameId, mode);
      // Not loadTeams(): generating draws new captains, and their names come
      // from the game, so the headings would keep the previous ones.
      await refreshGameData();
      // You regenerate from the list view after fixing the line-up; show the
      // result rather than leaving the admin on the list.
      rosterView = 'teams';
      showToast('Equipos generados', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al generar equipos', 'error');
    } finally {
      generatingTeams = false;
    }
  }

  async function handleSwap(playerIdA: number, playerIdB: number) {
    try {
      await api.swapTeamPlayers(gameId, playerIdA, playerIdB);
      // A swap can move a captain across, so the names can change too.
      await refreshGameData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al intercambiar jugadores', 'error');
    }
  }

  async function loadStats() {
    statsLoading = true;
    try {
      gameStats = await api.getGameStats(gameId);
    } catch {
      // Stats may not exist yet -- that's okay
      gameStats = null;
    } finally {
      statsLoading = false;
    }
  }

  onMount(() => {
    loadGame();
  });

  // SSE real-time updates
  $effect(() => {
    if (!game || isPast) return;

    const eventSource = new EventSource(`/api/games/${gameId}/events`);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'roster_update') {
        // Refetch game to get updated roster data
        refreshGameData();

        // Check if current user was auto-promoted
        if (
          data.action === 'leave' &&
          authStore.user &&
          userStatus === 'waitlisted'
        ) {
          // After refresh, check if status changed
          setTimeout(() => {
            if (game?.currentUserStatus === 'confirmed' && userStatus === 'waitlisted') {
              showToast("Te han subido a la lista de confirmados!", 'success');
            }
          }, 500);
        }
      }
    };

    eventSource.onerror = () => {
      // Silently handle SSE errors -- reconnection is automatic
    };

    return () => {
      eventSource.close();
    };
  });

  async function refreshGameData() {
    try {
      const prevStatus = game?.currentUserStatus;
      game = await api.getGame(gameId);
      if (authStore.user && game.confirmedPlayers) {
        const myEntry = game.confirmedPlayers.find(p => p.id === authStore.user!.id);
        bringingBall = myEntry?.bringingBall ?? false;
      }
      // Check for auto-promotion
      if (prevStatus === 'waitlisted' && game.currentUserStatus === 'confirmed') {
        showToast("Te han subido a la lista de confirmados!", 'success');
      }
      // Refetch stats for past games
      if (game.status === 'completed' || game.status === 'cancelled') {
        loadStats();
      }
      // Team assignments live on the roster rows, so any roster change can
      // invalidate them. Without this a removed player lingers in the team view.
      await loadTeams();
    } catch {
      // Silently fail -- game is already loaded
    }
  }

  async function handleJoin() {
    actionLoading = true;
    try {
      const result = await api.joinGame(gameId);
      showToast(
        result.status === 'waitlisted'
          ? `Estás en la lista de espera (posición #${result.position})`
          : "Te has unido al partido!",
        'success'
      );
      await refreshGameData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo unir', 'error');
    } finally {
      actionLoading = false;
    }
  }

  async function handleLeave() {
    actionLoading = true;
    try {
      await api.leaveGame(gameId);
      showToast("Has salido del partido", 'info');
      await refreshGameData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo salir', 'error');
    } finally {
      actionLoading = false;
    }
  }

  async function handleBallToggle() {
    const newValue = !bringingBall;
    bringingBall = newValue;
    try {
      await api.toggleBall(gameId, newValue);
    } catch (e) {
      bringingBall = !newValue; // Revert
      showToast('No se pudo actualizar el estado del balón', 'error');
    }
  }

  async function handleCancelGame() {
    actionLoading = true;
    try {
      await api.cancelGame(gameId);
      showToast('Partido cancelado', 'info');
      goto('/games');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo cancelar el partido', 'error');
    } finally {
      actionLoading = false;
      showCancelDialog = false;
    }
  }
</script>

<div class="bg-gray-50 dark:bg-transparent">
  <div class="max-w-lg mx-auto px-4 py-6">
    <!-- Back button -->
    <a href="/games" class="inline-flex items-center gap-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 mb-4" aria-label="Volver a partidos">
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M15 19l-7-7 7-7"/>
      </svg>
      Volver a partidos
    </a>

    {#if loading}
      <!-- Loading skeleton -->
      <div class="animate-pulse">
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
          <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded w-48 mb-2"></div>
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32 mb-4"></div>
          <div class="flex gap-2 mb-4">
            <div class="h-6 bg-gray-200 dark:bg-gray-700 rounded-full w-12"></div>
            <div class="h-6 bg-gray-200 dark:bg-gray-700 rounded-full w-16"></div>
          </div>
          <div class="h-2 bg-gray-200 dark:bg-gray-700 rounded-full w-full"></div>
        </div>
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
          {#each Array(5) as _}
            <div class="flex items-center gap-3 py-2">
              <div class="w-5 h-4 bg-gray-200 dark:bg-gray-700 rounded"></div>
              <div class="w-7 h-7 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
              <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-24"></div>
            </div>
          {/each}
        </div>
      </div>
    {:else if error}
      <div class="text-center py-12">
        <p class="text-red-500 dark:text-red-400 text-xs sm:text-sm mb-3">{error}</p>
        <button
          class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"
          onclick={() => loadGame()}
        >
          Reintentar
        </button>
      </div>
    {:else if game}
      {#if isPast}
        <!-- Post-game detail view -->
        <PostGameDetail
          {game}
          stats={gameStats}
          loading={statsLoading}
          onRefresh={refreshGameData}
        />
      {:else}
        <!-- Upcoming game info card -->
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6 mb-4">
          <div class="flex items-start justify-between mb-3">
            <div>
              <h2 class="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">
                {formatGameDate(game.date)}
              </h2>
              <p class="text-xs sm:text-sm text-gray-500 dark:text-gray-400">{game.location}</p>
            </div>
            <div class="flex gap-1.5 flex-shrink-0">
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-info-100 dark:bg-info-900 text-info-700 dark:text-info-300 border border-info-200 dark:border-info-800">
                {formatFormat(game.format)}
              </span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium
                {game.category === 'match' ? 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}">
                {formatCategory(game.category)}
              </span>
            </div>
          </div>

          <div class="mb-4">
            <ProgressBar
              confirmedCount={game.confirmedCount}
              minPlayers={game.minPlayers ?? getMinPlayers(game.format)}
              maxPlayers={game.maxPlayers}
            />
          </div>

          <!-- Ball count -->
          {#if ballCount > 0}
            <p class="text-xs text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1">
              <span role="img" aria-label="Balón">⚽</span>
              {ballCount} {ballCount === 1 ? 'balón confirmado' : 'balones confirmados'}
            </p>
          {:else}
            <p class="text-xs text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1">
              <span role="img" aria-label="Nadie trae balón">🥺</span>
              Nadie trae balón todavía
            </p>
          {/if}

          <!-- Action buttons -->
          <div class="flex flex-col gap-2 mt-4">
            {#if !isJoined}
              <button
                onclick={handleJoin}
                disabled={actionLoading}
                class="w-full py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg transition-colors disabled:opacity-50
                  {isFull
                    ? 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-800'
                    : 'bg-blush-600 dark:bg-blush-700 text-white hover:bg-blush-700 dark:hover:bg-blush-600'}"
              >
                {actionLoading ? 'Uniéndose...' : isFull ? 'Unirse a lista de espera' : 'Unirse al partido'}
              </button>
            {:else if isConfirmed}
              <div class="flex gap-2">
                <button
                  onclick={handleLeave}
                  disabled={actionLoading}
                  class="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50"
                >
                  {actionLoading ? 'Saliendo...' : 'Salir del partido'}
                </button>
                <button
                  onclick={handleBallToggle}
                  class="px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg border transition-colors
                    {bringingBall
                      ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
                      : 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'}"
                  title={bringingBall ? 'Vas a traer balón' : 'Toca para traer balón'}
                >
                  <span class="text-sm sm:text-base leading-none inline-block" role="img" aria-label="Balón">⚽</span>
                  {bringingBall ? 'Trae balón' : 'Traer balón'}
                </button>
              </div>
            {:else if isWaitlisted}
              <button
                onclick={handleLeave}
                disabled={actionLoading}
                class="w-full py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors disabled:opacity-50"
              >
                {actionLoading ? 'Saliendo...' : `Salir de espera (Posición #${waitlistPosition()})`}
              </button>
            {/if}
          </div>

          <!-- Admin actions -->
          {#if authStore.isAdmin}
            <div class="flex gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <a
                href="/admin/games?edit={game.id}"
                class="flex-1 py-1.5 sm:py-2 text-center text-xs sm:text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Editar partido
              </a>
              <button
                onclick={handleOpenAddPlayer}
                class="flex-1 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Agregar jugador
              </button>
              <button
                onclick={() => showCancelDialog = true}
                class="flex-1 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
              >
                Cancelar partido
              </button>
            </div>
          {/if}
        </div>

        <!-- Team generation (admin only, upcoming games) -->
        {#if authStore.isAdmin && game.status === 'upcoming'}
          <div class="mb-4 relative">
            {#if canGenerate}
              <div class="flex items-center gap-2">
                <button
                  onclick={() => showGenMenu = !showGenMenu}
                  disabled={generatingTeams}
                  class="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg bg-indigo-600 dark:bg-indigo-700 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors disabled:opacity-50"
                >
                  {generatingTeams ? 'Generando...' : hasTeams ? 'Regenerar Equipos' : 'Generar Equipos'}
                </button>
              </div>
              {#if showGenMenu}
                <div class="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 rounded-lg shadow-lg dark:shadow-gray-900/20 border border-gray-200 dark:border-gray-600 z-10 overflow-hidden">
                  <button
                    onclick={() => handleGenerateTeams('random')}
                    class="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm text-left text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    Aleatorio
                  </button>
                  <button
                    onclick={() => handleGenerateTeams('balanced')}
                    class="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm text-left text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 border-t border-gray-100 dark:border-gray-700 transition-colors"
                  >
                    Equilibrado (por nivel)
                  </button>
                </div>
              {/if}
            {:else}
              <button
                disabled
                class="w-full py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed"
                title="Se necesitan al menos 4 jugadores"
              >
                Generar Equipos (min. 4 jugadores)
              </button>
            {/if}
          </div>
        {/if}

        <!-- Teams / roster toggle (only meaningful once teams exist) -->
        {#if hasTeams}
          <div class="flex gap-1 mb-3 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
            <button
              onclick={() => rosterView = 'teams'}
              class="flex-1 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors {rosterView === 'teams' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}"
            >
              Equipos
            </button>
            <button
              onclick={() => rosterView = 'list'}
              class="flex-1 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors {rosterView === 'list' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}"
            >
              Lista
            </button>
          </div>
          {#if teamsStale}
            <div class="mb-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700">
              <p class="text-xs sm:text-sm text-amber-800 dark:text-amber-300">
                La lista ha cambiado desde que se generaron los equipos.
                {#if authStore.isAdmin}Regenera los equipos para repartir de nuevo.{/if}
              </p>
            </div>
          {/if}
        {/if}

        <!-- Share the line-up (anyone -- not just admins post it to the group).
             A plain link, not a button: navigator.share hung indefinitely on
             Chrome for Windows, leaving the button disabled and doing nothing. -->
        {#if hasTeams && game.status === 'upcoming' && shareUrl}
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="w-full mb-3 py-2 sm:py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.247-.694.247-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884a9.82 9.82 0 016.988 2.896 9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.885-9.885 9.885M20.52 3.449A11.82 11.82 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.88 11.88 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413"/>
            </svg>
            Compartir por WhatsApp
          </a>
        {/if}

        <!-- Teams or Roster section -->
        {#if hasTeams && teams && rosterView === 'teams'}
          <TeamDisplay
            teamA={teams.teamA}
            teamB={teams.teamB}
            {ballBringerIds}
            isAdmin={authStore.isAdmin}
            gameId={game.id}
            onSwap={authStore.isAdmin ? handleSwap : undefined}
            {teamAName}
            {teamBName}
          />
        {:else}
          <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm dark:shadow-gray-900/20 border border-gray-100 dark:border-gray-700 p-6">
            <RosterList
              confirmed={game.confirmedPlayers}
              waitlisted={game.waitlistedPlayers}
              maxPlayers={game.maxPlayers}
              isAdmin={authStore.isAdmin && game.status === 'upcoming'}
              onRemove={(player) => playerToRemove = player}
              removingId={removingPlayerId}
            />
          </div>
        {/if}
      {/if}
    {/if}
  </div>
</div>

<!-- Add player dialog (admin) -->
{#if showAddPlayer}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onclick={() => showAddPlayer = false}>
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="bg-white dark:bg-gray-800 rounded-t-xl sm:rounded-xl shadow-xl dark:shadow-gray-900/20 w-full max-w-sm max-h-[70vh] flex flex-col" onclick={(e) => e.stopPropagation()}>
      <div class="p-4 border-b border-gray-100 dark:border-gray-700">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100">Agregar jugador</h3>
          <button onclick={() => showAddPlayer = false} class="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400" aria-label="Cerrar">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <input
          type="text"
          placeholder="Buscar jugador..."
          bind:value={addPlayerSearch}
          class="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
        />
      </div>
      <div class="overflow-y-auto flex-1 p-2">
        {#if filteredPlayers.length === 0}
          <p class="text-sm text-gray-400 dark:text-gray-500 text-center py-4">
            {addPlayerSearch ? 'Sin resultados' : 'Todos los jugadores ya están en el partido'}
          </p>
        {:else}
          {#each filteredPlayers as player}
            <button
              onclick={() => handleAddPlayer(player.id)}
              disabled={addingPlayerId === player.id}
              class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 text-left"
            >
              <Avatar src={player.avatarUrl} name={player.displayName}
                class="w-8 h-8 rounded-full object-cover"
                fallbackClass="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 text-sm font-medium" />
              <span class="text-sm text-gray-700 dark:text-gray-300 flex-1">{player.displayName}</span>
              {#if addingPlayerId === player.id}
                <span class="text-xs text-gray-400 dark:text-gray-500">Agregando...</span>
              {:else}
                <svg class="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path d="M12 4v16m8-8H4"/>
                </svg>
              {/if}
            </button>
          {/each}
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Remove player confirmation (admin) -->
{#if playerToRemove}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
        ¿Quitar a {playerToRemove.displayName}?
      </h3>
      <p class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-4">
        Se liberará su lugar y el primero de la lista de espera pasará a confirmado. Se le avisará por email.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => playerToRemove = null}
          class="flex-1 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Cancelar
        </button>
        <button
          onclick={handleRemovePlayer}
          class="flex-1 py-1.5 sm:py-2 bg-red-600 dark:bg-red-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition-colors"
        >
          Sí, quitar
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Cancel confirmation dialog -->
{#if showCancelDialog}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl dark:shadow-gray-900/20 p-6 mx-4 max-w-sm w-full">
      <h3 class="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">¿Cancelar partido?</h3>
      <p class="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-4">
        Se cancelará el partido y se notificará a todos los jugadores. Esta acción no se puede deshacer.
      </p>
      <div class="flex gap-3">
        <button
          onclick={() => showCancelDialog = false}
          class="flex-1 py-1.5 sm:py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          Mantener partido
        </button>
        <button
          onclick={handleCancelGame}
          disabled={actionLoading}
          class="flex-1 py-1.5 sm:py-2 bg-red-600 dark:bg-red-700 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-red-700 dark:hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          {actionLoading ? 'Cancelando...' : 'Sí, cancelar'}
        </button>
      </div>
    </div>
  </div>
{/if}
