import L from 'leaflet';
import worldCountries from '../assets/world-countries-50m.json';
import { icon } from '../lib/icons.js';
import { esc, formatDistance, formatDuration, statusText } from '../lib/format.js';
import { getLanguage, t } from '../lib/i18n.js';

function flightCode(flight) {
  return flight?.callsign || flight?.flightNumber || '—';
}

function airportCode(airport) {
  return airport?.iata || airport?.icao || '—';
}

function airportCity(airport) {
  return airport?.city || airport?.name || airport?.iata || airport?.icao || '—';
}

function routeKey(flight) {
  return `${airportCode(flight?.origin)}|${airportCode(flight?.destination)}`;
}

function dateLabel(flight) {
  const raw = flight?.actualIn || flight?.actualOut || flight?.scheduledIn || flight?.scheduledOut || flight?.createdAt;
  const date = raw ? new Date(raw) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(getLanguage() === 'en' ? 'en-US' : 'zh-CN', {
    month: 'short',
    day: '2-digit',
  }).toUpperCase();
}

export class LaunchPage {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.selectedFamily = null;
    this.bound = false;
    this.profileTab = 'overview';
    this.homeMap = null;
    this.homeMapBounds = null;
    this.homeMapResize = () => this.homeMap?.invalidateSize();
  }

  mount() {
    this.update();
  }

  show() {
    this.update();
  }

  update() {
    if (!this.app.library) return;
    if (!this.selectedFamily) {
      this.selectedFamily = this.app.selectedGame?.family || this.app.games?.[0]?.family || 'msfs';
    }
    this.destroyMap();
    this.root.innerHTML = this.html();
    this.bind();
    this.initMap();
  }

  destroyMap() {
    if (this.homeMap) {
      window.removeEventListener('resize', this.homeMapResize);
      this.homeMap.remove();
      this.homeMap = null;
      this.homeMapBounds = null;
    }
  }

  airportCurve(from, to, steps = 32) {
    const [a, b] = [from, to];
    const dx = b[1] - a[1];
    const dy = b[0] - a[0];
    const length = Math.hypot(dx, dy) || 1;
    const bend = Math.min(2.4, length * 0.16) / length;
    const control = [
      (a[0] + b[0]) / 2 - dx * bend,
      (a[1] + b[1]) / 2 + dy * bend,
    ];
    const points = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const mt = 1 - t;
      points.push([
        mt * mt * a[0] + 2 * mt * t * control[0] + t * t * b[0],
        mt * mt * a[1] + 2 * mt * t * control[1] + t * t * b[1],
      ]);
    }
    return points;
  }

  initMap() {
    const el = this.root.querySelector('#sky-home-map');
    if (!el || this.homeMap) return;
    const flights = this.app.library?.flights || [];
    const activeId = this.app.activeFlight()?.id || '';
    this.homeMap = L.map(el, {
      zoomControl: false,
      attributionControl: false,
      worldCopyJump: true,
      minZoom: 2,
      maxZoom: 7,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      preferCanvas: true,
      dragging: true,
      scrollWheelZoom: false,
    });
    this.homeMap.setView([26, 108], 3, { animate: false });
    L.geoJSON(worldCountries, {
      interactive: false,
      smoothFactor: 1,
      style: {
        color: '#243d4b',
        weight: 0.55,
        fillColor: '#111a23',
        fillOpacity: 1,
      },
    }).addTo(this.homeMap);
    const allPoints = [];
    const airports = new Map();
    for (const flight of flights) {
      const origin = flight.origin;
      const destination = flight.destination;
      if (!origin || !destination) continue;
      if (!Number.isFinite(Number(origin.lat)) || !Number.isFinite(Number(origin.lon))) continue;
      if (!Number.isFinite(Number(destination.lat)) || !Number.isFinite(Number(destination.lon))) continue;
      const curved = this.airportCurve(
        [Number(origin.lat), Number(origin.lon)],
        [Number(destination.lat), Number(destination.lon)],
        32,
      );
      allPoints.push(...curved);
      const active = flight.id === activeId;
      const planned = flight.status !== 'flown';
      const line = L.polyline(curved, {
        color: active ? '#b9a0ff' : planned ? '#8978d8' : '#4da8b8',
        weight: active ? 2.4 : 1.25,
        opacity: active ? 0.96 : planned ? 0.55 : 0.42,
        dashArray: planned && !active ? '4 6' : null,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: true,
        className: active ? 'home-route-line is-active' : 'home-route-line',
      }).addTo(this.homeMap);
      line.on('click', () => this.app.openFlightDetail(flight.id));
      line.bindTooltip(`${esc(flightCode(flight))} · ${esc(airportCode(flight.origin))} → ${esc(airportCode(flight.destination))}`, {
        sticky: true,
        className: 'home-map-tooltip',
      });
      for (const airport of [flight.origin, flight.destination]) {
        if (!airport || !Number.isFinite(Number(airport.lat)) || !Number.isFinite(Number(airport.lon))) continue;
        const key = airport.icao || airport.iata;
        if (airports.has(key)) continue;
        airports.set(key, true);
        L.circleMarker([Number(airport.lat), Number(airport.lon)], {
          radius: 2.8,
          color: active ? '#d8caff' : '#6f91a2',
          weight: 1,
          fillColor: active ? '#a997f2' : '#18303d',
          fillOpacity: 1,
          interactive: true,
        }).addTo(this.homeMap).bindTooltip(`${esc(airportCode(airport))} ${esc(airport.name || '')}`, {
          direction: 'top',
          offset: [0, -4],
          className: 'home-map-tooltip',
        });
      }
    }
    if (allPoints.length > 1) {
      this.homeMapBounds = L.latLngBounds(allPoints);
      this.fitHomeMap();
    }
    setTimeout(() => this.homeMap?.invalidateSize(), 60);
    window.addEventListener('resize', this.homeMapResize);
  }

  fitHomeMap() {
    if (!this.homeMap || !this.homeMapBounds) return;
    this.homeMap.fitBounds(this.homeMapBounds.pad(0.16), {
      paddingTopLeft: [400, 76],
      paddingBottomRight: [50, 92],
      maxZoom: 5,
      animate: false,
    });
  }

  familyGames(family) {
    return (this.app.games || []).filter((game) => game.family === family);
  }

  activeGame() {
    const family = this.selectedFamily;
    const selected = this.app.selectedGame;
    if (selected?.family === family && this.familyGames(family).some((game) => game.target === selected.target)) {
      return selected;
    }
    return this.familyGames(family)[0] || null;
  }

  topRoutes(flights) {
    const map = new Map();
    for (const flight of flights) {
      const key = routeKey(flight);
      if (key.includes('—')) continue;
      const entry = map.get(key) || {
        key,
        from: airportCode(flight.origin),
        to: airportCode(flight.destination),
        fromCity: airportCity(flight.origin),
        toCity: airportCity(flight.destination),
        count: 0,
        last: flight,
      };
      entry.count += 1;
      if (new Date(flight.actualIn || flight.scheduledOut || flight.createdAt || 0) > new Date(entry.last.actualIn || entry.last.scheduledOut || entry.last.createdAt || 0)) {
        entry.last = flight;
      }
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || new Date(b.last.createdAt) - new Date(a.last.createdAt)).slice(0, 3);
  }

  activityBars(flights) {
    const months = [];
    const now = new Date();
    for (let i = 7; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: d.toLocaleDateString(getLanguage() === 'en' ? 'en-US' : 'zh-CN', { month: 'short' }).toUpperCase(),
        count: 0,
      });
    }
    const index = new Map(months.map((item) => [item.key, item]));
    for (const flight of flights) {
      const raw = flight.actualIn || flight.actualOut || flight.scheduledOut || flight.createdAt;
      const date = raw ? new Date(raw) : null;
      if (!date || Number.isNaN(date.getTime())) continue;
      const entry = index.get(`${date.getFullYear()}-${date.getMonth()}`);
      if (entry) entry.count += 1;
    }
    const max = Math.max(1, ...months.map((item) => item.count));
    return months.map((item) => ({ ...item, height: Math.max(8, Math.round((item.count / max) * 100)) }));
  }

  stats(flights) {
    const minutes = flights.reduce((sum, item) => sum + (Number(item.blockMinutes) || 0), 0);
    const distance = flights.reduce((sum, item) => sum + (Number(item.distanceNm) || 0), 0);
    const airports = new Set();
    const aircraft = new Set();
    for (const flight of flights) {
      for (const airport of [flight.origin, flight.destination, ...(flight.alternates || [])]) {
        if (airport?.icao || airport?.iata) airports.add(airport.icao || airport.iata);
      }
      if (flight.aircraft?.icao || flight.aircraft?.name) aircraft.add(flight.aircraft.icao || flight.aircraft.name);
    }
    return {
      flights: flights.length,
      flown: flights.filter((item) => item.status === 'flown').length,
      sessions: new Set(flights.map((item) => item.sessionId)).size,
      minutes,
      distance,
      airports: airports.size,
      aircraft: aircraft.size,
    };
  }

  html() {
    const flights = [...(this.app.library?.flights || [])];
    const allFlights = flights.sort((a, b) => new Date(b.actualIn || b.scheduledIn || b.createdAt || 0) - new Date(a.actualIn || a.scheduledIn || a.createdAt || 0));
    const stats = this.stats(allFlights);
    const nextFlight = this.app.activeFlight() || allFlights.find((item) => item.status !== 'flown') || allFlights[0] || null;
    const topRoutes = this.topRoutes(allFlights);
    const bars = this.activityBars(allFlights);
    const active = this.activeGame();
    const pilotId = this.app.settings?.pilotId || '1357946';
    const live = this.app.liveTelemetry;
    const selectedFamily = this.selectedFamily || this.app.selectedGame?.family || 'msfs';
    const tabs = [['overview', t('总览', 'Overview')], ['tracks', t('航迹', 'Tracks')], ['achievements', t('成就', 'Awards')]];
    const routeCards = topRoutes.length ? topRoutes.map((route) => `<button class="sky-route-card" type="button" data-flight-id="${esc(route.last.id)}">
      <span class="sky-route-top"><b>${esc(route.from)}</b><i>↗</i><b>${esc(route.to)}</b></span>
      <span class="sky-route-line"><i style="--route-color:${route.count > 1 ? '#a997f2' : '#72d8e7'}"></i></span>
      <span class="sky-route-meta">${esc(route.fromCity)} → ${esc(route.toCity)}</span>
      <span class="sky-route-count">${String(route.count).padStart(2, '0')}× <em>${t('航段', 'LEGS')}</em></span>
    </button>`).join('') : `<div class="sky-route-empty">${t('导入计划后显示常飞航路', 'Import a plan to see frequent routes')}</div>`;
    const recentRows = allFlights.slice(0, 4).map((flight) => `<button class="sky-recent-row" type="button" data-flight-id="${esc(flight.id)}">
      <span>${esc(dateLabel(flight))}</span><b>${esc(flightCode(flight))}</b><span>${esc(airportCode(flight.origin))} → ${esc(airportCode(flight.destination))}</span><em>${esc(statusText(flight.status))}</em>
    </button>`).join('');
    const badges = [
      { label: t('首航', 'FIRST FLIGHT'), value: stats.flights ? '01' : '—', active: stats.flights > 0 },
      { label: t('十段', 'TEN SECTORS'), value: stats.flights >= 10 ? '10' : `${stats.flights}/10`, active: stats.flights >= 10 },
      { label: t('千海里', '1K NM'), value: stats.distance >= 1000 ? '1K' : `${Math.round(stats.distance)}`, active: stats.distance >= 1000 },
      { label: t('多机场', 'AIRPORT HOPPER'), value: `${stats.airports}`, active: stats.airports >= 3 },
    ];
    const tabContent = this.profileTab === 'tracks'
      ? `<div class="sky-recent-list">${recentRows || `<div class="sky-route-empty">${t('暂无航段', 'No flights yet')}</div>`}</div>`
      : this.profileTab === 'achievements'
        ? `<div class="sky-badges">${badges.map((badge) => `<div class="sky-badge ${badge.active ? 'is-on' : ''}"><span>${badge.active ? '✦' : '·'}</span><b>${badge.value}</b><small>${badge.label}</small></div>`).join('')}</div>`
        : `<div class="sky-stats">${[
          [String(stats.flights).padStart(2, '0'), t('航段', 'SECTORS'), 'FLIGHTS'],
          [`${Math.floor(stats.minutes / 60)}h ${String(stats.minutes % 60).padStart(2, '0')}m`, t('飞行时间', 'BLOCK TIME'), 'LOGGED'],
          [`${(stats.distance / 1000).toFixed(1)}k`, t('航程 / 海里', 'DISTANCE'), 'NM'],
          [String(stats.airports), t('机场', 'AIRPORTS'), 'VISITED'],
          [String(stats.aircraft), t('机型', 'AIRCRAFT'), 'TYPES'],
          [String(stats.sessions), t('游戏会话', 'SESSIONS'), 'GAMES'],
        ].map(([value, label, micro]) => `<div class="sky-stat"><small>${micro}</small><strong>${value}</strong><span>${label}</span></div>`).join('')}</div>
        <div class="sky-activity">
          <div class="sky-section-head"><span>FLIGHT ACTIVITY</span><b>${new Date().getFullYear()}</b></div>
          <div class="sky-bars">${bars.map((bar) => `<i style="--h:${bar.height}%"><span>${bar.count || ''}</span><em>${bar.label}</em></i>`).join('')}</div>
        </div>`;

    return `<div class="sky-home">
      <div class="sky-home-map" id="sky-home-map" aria-label="我的飞行地图"></div>
      <div class="sky-map-badge"><i></i><span>MY FLIGHTS</span><b>${String(allFlights.length).padStart(2, '0')} SECTORS</b></div>
      <div class="sky-map-caption"><span>SKYLOG / WORLD VIEW</span><span>Natural Earth · local vector data</span></div>

      <aside class="sky-profile-panel">
        <div class="sky-profile-cover">
          <div class="sky-cover-orbit"></div>
          <span>FLIGHT DECK / HOME</span>
          <span class="sky-cover-icons">${icon('expand', 12)}${icon('x', 12)}</span>
        </div>
        <div class="sky-avatar">${icon('navigation', 28)}</div>
        <div class="sky-profile-body">
          <div class="sky-identity">
            <div><h1>Captain WYK</h1><small>PILOT ${esc(pilotId)}  ·  SHANGHAI</small></div>
            <button type="button" data-home-action="settings">${t('编辑', 'EDIT')}</button>
          </div>
          <p class="sky-tagline">${t('把每一次起飞，都留在地图上。', 'Every departure becomes a track on the map.')}</p>
          <div class="sky-section-head"><span>TOP ROUTES</span><small>${t('常飞航路', 'FREQUENT')}</small><button type="button" data-home-action="log">${t('查看全部', 'VIEW ALL')} →</button></div>
          <div class="sky-route-grid">${routeCards}</div>
          <div class="sky-tabs">${tabs.map(([key, label]) => `<button type="button" class="${this.profileTab === key ? 'is-active' : ''}" data-profile-tab="${key}">${label}</button>`).join('')}</div>
          <div class="sky-tab-content">${tabContent}</div>
          <button class="sky-launch" type="button" data-home-action="${active ? 'launch' : 'scan'}">
            <span class="sky-launch-icon">${icon(active ? 'play' : 'scan', 17)}</span>
            <span><b>${active ? t('启动模拟飞行', 'LAUNCH SIMULATOR') : t('扫描模拟器', 'SCAN FOR SIMULATOR')}</b><small>${active ? esc(active.title) : t('未检测到游戏', 'NO SIMULATOR')}</small></span>
            <span class="sky-launch-state">${live.active ? t('记录中', 'RECORDING') : (active ? 'MSFS 2024 · READY' : 'SCAN')} ↗</span>
          </button>
        </div>
      </aside>

      <section class="sky-map-content">
        <div class="sky-map-tools">
          <button type="button" data-home-map-action="zoom-in" title="放大">${icon('plus', 16)}</button>
          <button type="button" data-home-map-action="zoom-out" title="缩小">${icon('minus', 16)}</button>
          <button type="button" data-home-map-action="fit" title="适应全部航迹">${icon('target', 16)}</button>
          <button type="button" data-home-action="map" title="打开地图">${icon('map', 16)}</button>
          <button type="button" data-home-action="settings" title="设置">${icon('settings', 16)}</button>
        </div>
        <div class="sky-next-card">
          <div class="sky-next-top"><span>NEXT FLIGHT / CONTINUE</span><b>${live.active ? 'RECORDING' : 'READY'}</b></div>
          ${nextFlight ? `<button class="sky-next-route" type="button" data-flight-id="${esc(nextFlight.id)}"><code>${esc(airportCode(nextFlight.origin))}</code><span>→</span><code>${esc(airportCode(nextFlight.destination))}</code></button>
            <div class="sky-next-meta">${esc(flightCode(nextFlight))} · ${esc(nextFlight.aircraft?.name || nextFlight.aircraft?.icao || '—')} · ${esc(formatDuration(nextFlight.blockMinutes, 'compact'))}</div>
            <div class="sky-next-actions"><button type="button" data-flight-id="${esc(nextFlight.id)}">${t('查看航段', 'VIEW LEG')}</button><button type="button" data-home-action="map">${t('地图', 'MAP')} ↗</button></div>`
            : `<div class="sky-next-empty">${t('导入计划后显示下一段航程', 'Import a plan to show your next leg')}</div><div class="sky-next-actions"><button type="button" data-home-action="import">${t('导入 SimBrief', 'IMPORT SIMBRIEF')}</button></div>`}
        </div>
        <div class="sky-home-hint"><span>${t('航迹贯穿每一次起飞与落地', 'A track from every departure to every arrival')}</span><span>${stats.flights} SECTORS · ${Math.floor(stats.minutes / 60)} HRS</span></div>
      </section>
    </div>`;
  }

  bind() {
    if (this.bound) return;
    this.bound = true;
    this.root.addEventListener('click', async (event) => {
      const mapAction = event.target.closest('[data-home-map-action]')?.dataset.homeMapAction;
      if (mapAction) {
        if (mapAction === 'zoom-in') this.homeMap?.zoomIn();
        else if (mapAction === 'zoom-out') this.homeMap?.zoomOut();
        else if (mapAction === 'fit') this.fitHomeMap();
        return;
      }
      const tab = event.target.closest('[data-profile-tab]');
      if (tab) {
        this.profileTab = tab.dataset.profileTab;
        this.update();
        return;
      }
      const flightButton = event.target.closest('[data-flight-id]');
      if (flightButton) {
        this.app.openFlightDetail(flightButton.dataset.flightId);
        return;
      }
      const action = event.target.closest('[data-home-action]')?.dataset.homeAction;
      if (!action) return;
      if (action === 'launch') await this.app.launchGame(this.activeGame());
      else if (action === 'import') this.app.openImport();
      else if (action === 'create') this.app.openCreate();
      else if (action === 'log') this.app.navigate('log');
      else if (action === 'map') this.app.navigate('map');
      else if (action === 'settings') this.app.navigate('settings');
      else if (action === 'scan') await this.app.scanAllGames({ force: true });
      else if (action === 'pick') await this.app.pickGame();
    });
  }
}
