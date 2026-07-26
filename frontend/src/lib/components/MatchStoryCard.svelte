<!-- frontend/src/lib/components/MatchStoryCard.svelte -->
<script lang="ts">
  interface Props {
    scoreHome: number;
    scoreAway: number;
    teamHome: string;
    teamAway: string;
    format: string;
    dateLabel: string;
    typeLabel: string;
    mvpName: string | null;
    logoSrc: string;
  }
  let { scoreHome, scoreAway, teamHome, teamAway, format, dateLabel, typeLabel, mvpName, logoSrc }: Props = $props();

  import gogogoLogo from '../../images/gmadrid-gogogo.png';

  function split(title: string): { lead: string; rest: string } {
    const [lead, ...rest] = title.split(' ');
    return { lead, rest: rest.join(' ') };
  }
  const home = $derived(split(teamHome));
  const away = $derived(split(teamAway));
</script>

<div class="card">
  <div class="pride-top"></div>
  <div class="pitch"></div>

  <div class="brand">
    <div class="logo"><img src={logoSrc} alt="Pink Card" /></div>
    <div class="word">
      <div class="name">Pink <span class="c">Card</span></div>
      <div class="sub">GMadrid Fútbol Sala</div>
    </div>
  </div>

  <div class="eyebrow">
    <span class="label">{typeLabel}</span>
    <span class="date">{dateLabel}</span>
  </div>

  <div class="hero">
    <div class="teams">
      <div class="team a"><div class="title"><span class="lead">{home.lead}</span> {home.rest}</div></div>
      <div class="score">{scoreHome}<span class="dash">–</span>{scoreAway}</div>
      <div class="team b"><div class="title"><span class="lead">{away.lead}</span> {away.rest}</div></div>
    </div>

    <div class="fmt">
      <span class="chip format">{format}</span>
    </div>

    {#if mvpName}
      <div class="mvp">
        <div class="star">★</div>
        <div class="txt"><div class="k">MVP del partido</div><div class="v">{mvpName}</div></div>
      </div>
    {/if}
  </div>

  <div class="foot">
    <div class="pride">
      <span class="flag">
        <span style="background:#e40303"></span><span style="background:#ff8c00"></span><span style="background:#ffed00"></span><span style="background:#008026"></span><span style="background:#004dff"></span><span style="background:#750787"></span>
      </span>
      Play with Pride
    </div>
    <img class="gmadrid" src={gogogoLogo} alt="GMadrid" />
  </div>
</div>

<style>
  .card {
    position: relative; width: 360px; height: 640px; box-sizing: border-box;
    padding: 26px 24px 22px; overflow: hidden; color: #fff; isolation: isolate;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    display: flex; flex-direction: column;
    background:
      radial-gradient(120% 60% at 50% -6%, #3a2130 0%, rgba(58,33,48,0) 60%),
      linear-gradient(180deg, #2a1826 0%, #160d14 100%);
  }
  .pride-top { position: absolute; top: 0; left: 0; right: 0; height: 5px;
    background: linear-gradient(90deg,#e40303,#ff8c00,#ffed00,#008026,#004dff,#750787); }
  /* faint football-pitch markings: centre circle + halfway line, behind content */
  .pitch { position: absolute; inset: 0; z-index: -1; opacity: 0.06; pointer-events: none;
    background:
      radial-gradient(circle at 50% 42%, transparent 78px, #fff 79px, transparent 81px),
      linear-gradient(90deg, transparent 49.6%, #fff 49.6%, #fff 50.4%, transparent 50.4%); }

  .brand { display: flex; align-items: center; gap: 10px; }
  .logo { width: 40px; height: 40px; border-radius: 12px; flex: none; display: flex;
    align-items: center; justify-content: center; background: linear-gradient(180deg,#3a2130,#2b1a24); }
  .logo img { width: 30px; height: 30px; object-fit: contain; }
  .word { line-height: 1; }
  .word .name { font-size: 15px; font-weight: 800; letter-spacing: -0.01em; }
  .word .name .c { color: #f472b6; }
  .word .sub { font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.5); margin-top: 3px; }

  .eyebrow { display: flex; justify-content: space-between; align-items: center; margin-top: 26px; }
  .eyebrow .label { font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(255,255,255,0.62); }
  .eyebrow .date { font-size: 11px; letter-spacing: 0.08em; color: rgba(255,255,255,0.5); }

  .hero { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .teams { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px; }
  .team { text-align: center; }
  .team .title { display: flex; align-items: center; justify-content: center; flex-wrap: wrap;
    gap: 4px 7px; font-size: 16px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; }
  .team.a .title { color: #f9a8d4; }
  .team.b .title { color: #8fd4b2; }
  .team .lead { font-weight: 600; opacity: 0.72; }
  .score { font-size: 58px; font-weight: 800; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .score .dash { opacity: 0.4; font-weight: 600; padding: 0 4px; }

  .fmt { display: flex; justify-content: center; gap: 8px; margin-top: 18px; }
  .chip { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; padding: 5px 11px; border-radius: 999px; }
  .chip.format { background: rgba(91,134,201,0.2); color: #a9c4ee; border: 1px solid rgba(91,134,201,0.4); }

  .mvp { margin-top: 20px; display: flex; align-items: center; gap: 12px;
    background: linear-gradient(180deg, rgba(245,181,68,0.14), rgba(245,181,68,0.05));
    border: 1px solid rgba(245,181,68,0.32); border-radius: 16px; padding: 12px 14px; }
  .mvp .star { width: 38px; height: 38px; border-radius: 11px; flex: none; display: flex;
    align-items: center; justify-content: center; background: rgba(245,181,68,0.18); color: #f5b544; font-size: 19px; }
  .mvp .txt { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
  .mvp .txt .k { font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; color: #f5b544; white-space: nowrap; }
  .mvp .txt .v { font-size: 17px; font-weight: 800; margin-top: 3px; }

  .foot { display: flex; align-items: center; justify-content: space-between; margin-top: 20px;
    padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.08); }
  .foot .pride { display: flex; align-items: center; gap: 8px; font-size: 11px; color: rgba(255,255,255,0.62); }
  .foot .pride .flag { width: 26px; height: 14px; border-radius: 3px; overflow: hidden; display: flex; flex-direction: column; }
  .foot .pride .flag span { flex: 1; }
  .foot .gmadrid { height: 15px; width: auto; display: block; }
</style>
