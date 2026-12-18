/**
 * Joya Intelligence Workspace & Live World Telemetry Engine
 * Serves verified real-time geospatial feeds (ISS, OpenSky ADS-B, USGS Seismic,
 * Open-Meteo Weather, World Bank Macro) and the unified "/" & "/console" workspace.
 */

const WORLD_HUBS = [
  { name: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  { name: 'Mumbai', lat: 19.0760, lon: 72.8777 },
  { name: 'London', lat: 51.5074, lon: -0.1278 },
  { name: 'Washington', lat: 38.9072, lon: -77.0369 }
];

// Generalized continental outlines [lon, lat] polygons for crisp 2D Canvas map rendering
const CONTINENT_POLYGONS = [
  [[-168,65],[-140,70],[-95,72],[-65,65],[-53,47],[-67,44],[-81,25],[-97,26],[-105,20],[-84,9],[-79,8],[-88,16],[-105,20],[-117,32],[-125,49],[-140,60],[-168,65]],
  [[-80,10],[-70,12],[-50,1],[-35,-6],[-39,-22],[-53,-33],[-68,-54],[-74,-46],[-71,-18],[-81,-4],[-80,10]],
  [[-10,36],[0,38],[5,44],[2,51],[10,55],[18,55],[28,60],[30,70],[14,68],[5,60],[-5,50],[-9,43],[-10,36]],
  [[-17,15],[-6,36],[11,37],[32,31],[43,12],[51,12],[40,-5],[33,-26],[18,-34],[12,-16],[9,4],[-8,5],[-17,15]],
  [[27,41],[42,42],[55,25],[68,23],[77,8],[80,13],[89,22],[98,16],[104,2],[109,12],[122,31],[129,35],[141,45],[160,60],[178,66],[130,72],[70,73],[42,67],[30,60],[27,41]],
  [[114,-22],[130,-12],[142,-11],[153,-28],[147,-38],[136,-35],[115,-34],[114,-22]]
];

const GODS_EYE_API_KEYS = [
  {
    name: 'Google Maps',
    envVar: 'GOOGLE_MAPS_API_KEY',
    tier: 'Metered / Paid',
    tierTone: 'amber',
    purpose: 'Photorealistic 3D Tiles, place search, and Street View (keyless fallback: Esri World Imagery + OSM).',
    url: 'https://developers.google.com/maps/documentation/tile/get-api-key'
  },
  {
    name: 'OpenAI',
    envVar: 'OPENAI_API_KEY',
    tier: 'Metered / Paid',
    tierTone: 'amber',
    purpose: 'OpenAI Realtime voice control and optional typed chat / HUD summary (ChatGPT OAuth also supported).',
    url: 'https://platform.openai.com/api-keys'
  },
  {
    name: 'Google Gemini',
    envVar: 'GEMINI_API_KEY',
    tier: 'Metered / Free Tier',
    tierTone: 'blue',
    purpose: 'Gemini Live voice control and typed chat (/api/gemini/chat).',
    url: 'https://aistudio.google.com/apikey'
  },
  {
    name: 'AISStream',
    envVar: 'AISSTREAM_API_KEY',
    tier: 'Free',
    tierTone: 'green',
    purpose: 'Live AIS maritime vessels and ships worldwide via WebSocket (/api/vessels).',
    url: 'https://aisstream.io'
  },
  {
    name: 'Liveuamap',
    envVar: 'LIVEUAMAP_API_KEY',
    tier: 'Paid / Metered',
    tierTone: 'amber',
    purpose: 'Precise conflict points in the News layer alongside keyless GDELT articles.',
    url: 'https://liveuamap.com/promo/api'
  },
  {
    name: 'World News API',
    envVar: 'WORLDNEWSAPI_KEY',
    tier: 'Free + Paid',
    tierTone: 'green',
    purpose: 'Local country news in the News layer (free tier: 50 points/day).',
    url: 'https://worldnewsapi.com/console/'
  },
  {
    name: 'TomTom',
    envVar: 'TOMTOM_API_KEY',
    tier: 'Free / Freemium',
    tierTone: 'green',
    purpose: 'Live traffic flow & incidents (200,000 free tile requests/month; keyless fallback runs simulation).',
    url: 'https://my.tomtom.com/keys'
  },
  {
    name: 'Cesium ion',
    envVar: 'CESIUM_ION_TOKEN',
    tier: 'Free Community',
    tierTone: 'green',
    purpose: 'Bing imagery map stacks, Cesium World Terrain, and ion-hosted Google 3D Tiles.',
    url: 'https://ion.cesium.com/tokens'
  },
  {
    name: 'OpenSky Network',
    envVar: 'OPENSKY_CLIENT_ID + OPENSKY_CLIENT_SECRET',
    tier: 'Free OAuth',
    tierTone: 'green',
    purpose: 'Higher flight-polling credits for ADS-B aircraft (anonymous keyless mode also works with rate limits).',
    url: 'https://opensky-network.org'
  },
  {
    name: 'Mapillary',
    envVar: 'MAPILLARY_CLIENT_TOKEN',
    tier: 'Free',
    tierTone: 'green',
    purpose: 'Street-level imagery and coverage tiles in the Street Level layer.',
    url: 'https://www.mapillary.com/dashboard/developers'
  },
  {
    name: 'Launch Library 2',
    envVar: 'LL2_API_TOKEN',
    tier: 'Optional Paid',
    tierTone: 'slate',
    purpose: 'Raises request limits for Launch Library 2 space missions (standard public feed works keyless).',
    url: 'https://thespacedevs.com/supportus'
  }
];

let worldTelemetryCache = { ts: 0, data: null };

async function safeJsonFetch(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Joya-Intel-Console/2.1', 'Accept': 'application/json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchIssTelemetry() {
  try {
    const v = await safeJsonFetch('https://api.wheretheiss.at/v1/satellites/25544', 6500);
    if (v?.latitude !== undefined) {
      return {
        status: 'online',
        source: 'wheretheiss.at',
        lat: Number(v.latitude.toFixed(4)),
        lon: Number(v.longitude.toFixed(4)),
        altitudeKm: Number((v.altitude || 408).toFixed(1)),
        velocityKmh: Math.round(v.velocity || 27600),
        visibility: v.visibility || 'orbital'
      };
    }
  } catch (_) {}
  try {
    const o = await safeJsonFetch('http://api.open-notify.org/iss-now.json', 6500);
    if (o?.iss_position?.latitude !== undefined) {
      return {
        status: 'online',
        source: 'open-notify.org',
        lat: Number(parseFloat(o.iss_position.latitude).toFixed(4)),
        lon: Number(parseFloat(o.iss_position.longitude).toFixed(4)),
        altitudeKm: 408.0,
        velocityKmh: 27600,
        visibility: 'orbital'
      };
    }
  } catch (_) {}
  return null;
}

async function fetchLiveFlights() {
  // 1. OpenSky global ADS-B
  try {
    const os = await safeJsonFetch('https://opensky-network.org/api/states/all', 6500);
    if (Array.isArray(os?.states) && os.states.length > 0) {
      const valid = os.states.filter(s => s[5] != null && s[6] != null && !s[8]);
      const step = Math.max(1, Math.floor(valid.length / 75));
      const sample = [];
      for (let i = 0; i < valid.length && sample.length < 75; i += step) {
        const s = valid[i];
        sample.push({
          icao24: s[0],
          callsign: (s[1] || 'N/A').trim() || s[0],
          country: s[2] || 'Unknown',
          lon: Number(s[5].toFixed(3)),
          lat: Number(s[6].toFixed(3)),
          altitudeM: s[7] != null ? Math.round(s[7]) : null,
          velocityMs: s[9] != null ? Math.round(s[9]) : null,
          headingDeg: s[10] != null ? Math.round(s[10]) : 0
        });
      }
      if (sample.length > 0) return { status: 'online', source: 'opensky-network.org', totalActive: valid.length, sample };
    }
  } catch (_) {}

  // 2. Cloud-resilient fallback A: adsb.lol global
  const adsbUrls = [
    'https://api.adsb.lol/v2/ladd',
    'https://api.adsb.lol/v2/lat/28.6/lon/77.2/dist/250',
    'https://api.adsb.lol/v2/lat/51.5/lon/-0.1/dist/250'
  ];
  const mergedAc = [];
  const adsbResults = await Promise.allSettled(adsbUrls.map(u => safeJsonFetch(u, 4500)));
  for (const res of adsbResults) {
    if (res.status === 'fulfilled' && Array.isArray(res.value?.ac)) {
      for (const a of res.value.ac) {
        if (a.lat != null && a.lon != null) mergedAc.push(a);
      }
    }
  }
  if (mergedAc.length > 0) {
    const step = Math.max(1, Math.floor(mergedAc.length / 80));
    const sample = [];
    for (let i = 0; i < mergedAc.length && sample.length < 80; i += step) {
      const a = mergedAc[i];
      sample.push({
        icao24: a.hex || 'unknown',
        callsign: (a.flight || a.r || a.hex || 'N/A').trim(),
        country: a.t || 'ADS-B',
        lon: Number(a.lon.toFixed(3)),
        lat: Number(a.lat.toFixed(3)),
        altitudeM: typeof a.alt_baro === 'number' ? Math.round(a.alt_baro * 0.3048) : null,
        velocityMs: typeof a.gs === 'number' ? Math.round(a.gs * 0.5144) : null,
        headingDeg: typeof a.track === 'number' ? Math.round(a.track) : 0
      });
    }
    return { status: 'online', source: 'adsb.lol', totalActive: mergedAc.length, sample };
  }

  // 3. Cloud-resilient fallback B: FlightRadar24 public regional radar sectors
  const fr24Zones = [
    'https://data-cloud.flightradar24.com/zones/fcgi/feed.js?bounds=40,5,65,100&adsb=1&air=1&gnd=0',
    'https://data-cloud.flightradar24.com/zones/fcgi/feed.js?bounds=55,35,-12,35&adsb=1&air=1&gnd=0',
    'https://data-cloud.flightradar24.com/zones/fcgi/feed.js?bounds=50,24,-125,-65&adsb=1&air=1&gnd=0'
  ];
  const frEntries = [];
  const frRes = await Promise.allSettled(fr24Zones.map(u => safeJsonFetch(u, 4500)));
  for (const res of frRes) {
    if (res.status === 'fulfilled' && res.value) {
      for (const [, v] of Object.entries(res.value)) {
        if (Array.isArray(v) && v.length >= 14 && typeof v[1] === 'number' && typeof v[2] === 'number') {
          frEntries.push(v);
        }
      }
    }
  }
  if (frEntries.length > 0) {
    const step = Math.max(1, Math.floor(frEntries.length / 90));
    const sample = [];
    for (let i = 0; i < frEntries.length && sample.length < 90; i += step) {
      const v = frEntries[i];
      sample.push({
        icao24: v[0] || 'unknown',
        callsign: String(v[16] || v[13] || v[9] || v[0] || 'N/A').trim(),
        country: (v[11] && v[12]) ? `${v[11]}→${v[12]}` : (v[8] || 'ADS-B'),
        lon: Number(v[2].toFixed(3)),
        lat: Number(v[1].toFixed(3)),
        altitudeM: typeof v[4] === 'number' ? Math.round(v[4] * 0.3048) : null,
        velocityMs: typeof v[5] === 'number' ? Math.round(v[5] * 0.5144) : null,
        headingDeg: typeof v[3] === 'number' ? Math.round(v[3]) : 0
      });
    }
    return { status: 'online', source: 'flightradar24-public', totalActive: frEntries.length, sample };
  }
  return { status: 'unavailable', source: 'none', totalActive: 0, sample: [] };
}

async function fetchWorldTelemetry({ godEyeTelemetry, ontologyGraph, checkLocal3d = false } = {}) {
  const now = Date.now();
  if (worldTelemetryCache.data && now - worldTelemetryCache.ts < 12000 && worldTelemetryCache.data.iss && worldTelemetryCache.data.flights?.totalActive > 0) {
    return {
      ...worldTelemetryCache.data,
      cached: true,
      system: godEyeTelemetry || worldTelemetryCache.data.system,
      ontology: ontologyGraph ? { nodes: ontologyGraph.nodes?.length || 0, edges: ontologyGraph.edges?.length || 0 } : worldTelemetryCache.data.ontology
    };
  }

  const [issRes, flightsRes, quakesRes, weatherRes, wbRes, fxRes, local3dUp] = await Promise.allSettled([
    fetchIssTelemetry(),
    fetchLiveFlights(),
    safeJsonFetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', 6000),
    safeJsonFetch(`https://api.open-meteo.com/v1/forecast?latitude=${WORLD_HUBS.map(h => h.lat).join(',')}&longitude=${WORLD_HUBS.map(h => h.lon).join(',')}&current=temperature_2m,wind_speed_10m`, 6000),
    safeJsonFetch('https://api.worldbank.org/v2/country/IND/indicator/NY.GDP.MKTP.KD.ZG?format=json&mrv=3', 7500),
    safeJsonFetch('https://api.frankfurter.app/latest?from=USD&to=INR,EUR', 5000),
    checkLocal3d
      ? safeJsonFetch('http://127.0.0.1:4173', 900).then(() => true).catch(() => false)
      : Promise.resolve(false)
  ]);

  const iss = issRes.status === 'fulfilled' ? issRes.value : null;
  const flights = flightsRes.status === 'fulfilled' ? flightsRes.value : { status: 'unavailable', totalActive: 0, sample: [] };

  let quakes = { status: 'unavailable', total24h: 0, events: [] };
  if (quakesRes.status === 'fulfilled' && Array.isArray(quakesRes.value?.features)) {
    const feats = quakesRes.value.features;
    quakes = {
      status: 'online',
      total24h: feats.length,
      events: feats.slice(0, 25).map(f => ({
        id: f.id,
        mag: f.properties?.mag,
        place: f.properties?.place || 'Unknown region',
        time: f.properties?.time ? new Date(f.properties.time).toISOString() : null,
        lon: Number((f.geometry?.coordinates?.[0] || 0).toFixed(3)),
        lat: Number((f.geometry?.coordinates?.[1] || 0).toFixed(3)),
        depthKm: Number((f.geometry?.coordinates?.[2] || 0).toFixed(1))
      }))
    };
  }

  let weather = [];
  if (weatherRes.status === 'fulfilled') {
    const arr = Array.isArray(weatherRes.value) ? weatherRes.value : [weatherRes.value];
    weather = WORLD_HUBS.map((hub, idx) => ({
      city: hub.name,
      lat: hub.lat,
      lon: hub.lon,
      tempC: arr[idx]?.current?.temperature_2m ?? null,
      windKmh: arr[idx]?.current?.wind_speed_10m ?? null
    }));
  }

  let macro = null;
  if (wbRes.status === 'fulfilled' && Array.isArray(wbRes.value) && Array.isArray(wbRes.value[1])) {
    const latest = wbRes.value[1].find(item => item && item.value !== null);
    if (latest) {
      macro = {
        country: 'India',
        indicator: 'GDP Growth (Annual %)',
        year: latest.date,
        value: Number(latest.value.toFixed(2))
      };
    }
  }
  if (!macro && fxRes?.status === 'fulfilled' && fxRes.value?.rates?.INR) {
    macro = {
      country: 'USD/INR FX',
      indicator: 'Live Reference Rate',
      year: fxRes.value.date || 'Live',
      value: Number(fxRes.value.rates.INR.toFixed(2)),
      unit: 'INR'
    };
  }

  const payload = {
    timestamp: new Date().toISOString(),
    cached: false,
    iss,
    flights,
    quakes,
    weather,
    macro,
    local3dViewer: {
      url: 'http://127.0.0.1:4173',
      reachable: local3dUp.status === 'fulfilled' ? Boolean(local3dUp.value) : false
    },
    system: godEyeTelemetry || {},
    ontology: ontologyGraph ? { nodes: ontologyGraph.nodes?.length || 0, edges: ontologyGraph.edges?.length || 0 } : { nodes: 0, edges: 0 }
  };

  worldTelemetryCache = { ts: now, data: payload };
  return payload;
}

function renderConsoleHtml({ selfUrl = '', toolsCount = 28, model = 'gemini-3.5-flash', activeProvider = 'Standby' } = {}) {
  const polygonsJson = JSON.stringify(CONTINENT_POLYGONS);
  const godsEyeKeysJson = JSON.stringify(GODS_EYE_API_KEYS);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <!-- JOYA // TACTICAL INTELLIGENCE CONSOLE -->
  <title>Joya — Intelligence Workspace</title>
  <link rel="icon" href="data:," />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" defer></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js" defer></script>
  <script src="https://unpkg.com/vis-network/standalone/umd/vis-network.min.js" defer></script>
  <style>
    :root {
      --bg-app: #020817;
      --bg-sidebar: rgba(4, 13, 30, 0.94);
      --bg-surface: rgba(8, 22, 48, 0.78);
      --bg-elevated: rgba(12, 32, 68, 0.72);
      --bg-hover: rgba(14, 165, 233, 0.14);
      --bg-input: rgba(3, 11, 26, 0.9);
      --border: rgba(56, 189, 248, 0.22);
      --border-strong: rgba(56, 189, 248, 0.45);
      --text: #f0f9ff;
      --text-secondary: #bae6fd;
      --text-muted: #7dd3fc;
      --accent: #0ea5e9;
      --accent-hover: #0284c7;
      --accent-soft: rgba(14, 165, 233, 0.16);
      --green: #22d3ee;
      --green-soft: rgba(34, 211, 238, 0.12);
      --amber: #f59e0b;
      --amber-soft: rgba(245, 158, 11, 0.14);
      --red: #f43f5e;
      --red-soft: rgba(244, 63, 94, 0.14);
      --sky: #38bdf8;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --radius: 10px;
      --radius-sm: 7px;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; scrollbar-width: thin; scrollbar-color: rgba(56, 189, 248, 0.3) transparent; }
    html, body {
      height: 100%;
      background:
        radial-gradient(ellipse 80% 50% at 55% -10%, rgba(14, 165, 233, 0.22), transparent 60%),
        radial-gradient(circle at 15% 85%, rgba(37, 99, 235, 0.15), transparent 45%),
        var(--bg-app);
      color: var(--text);
      font-family: var(--sans);
      font-size: 13.5px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    .app-shell { display: flex; min-height: 100vh; width: 100%; }

    /* Sidebar */
    .sidebar {
      width: 204px;
      flex-shrink: 0;
      background: var(--bg-sidebar);
      border-right: 1px solid var(--border);
      box-shadow: inset -1px 0 24px rgba(14, 165, 233, 0.06);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 14px 10px;
      position: sticky;
      top: 0;
      height: 100vh;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 8px 14px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 12px;
    }
    .brand-mark {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      box-shadow: 0 0 16px rgba(14, 165, 233, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 700;
      font-size: 14px;
      letter-spacing: -0.02em;
      flex-shrink: 0;
    }
    .brand-name { font-size: 15px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
    .brand-tag { font-size: 11px; color: var(--text-muted); }

    .nav-group { display: flex; flex-direction: column; gap: 3px; }
    .nav-label {
      font-size: 11px;
      font-weight: 500;
      color: var(--text-muted);
      padding: 6px 10px 4px;
    }
    .nav-btn {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-secondary);
      font-family: var(--sans);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: background 0.12s, color 0.12s, border-color 0.12s;
    }
    .nav-btn svg { width: 16px; height: 16px; flex-shrink: 0; opacity: 0.78; }
    .nav-btn:hover { background: var(--bg-hover); color: var(--text); }
    .nav-btn.active {
      background: var(--bg-elevated);
      color: var(--text);
      border-color: var(--border);
    }
    .nav-btn.active svg { color: var(--accent); opacity: 1; }

    .sidebar-foot {
      border-top: 1px solid var(--border);
      padding-top: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .foot-meta {
      background: var(--bg-surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px;
      font-size: 12px;
    }
    .foot-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px; }
    .foot-row:last-child { margin-bottom: 0; }
    .foot-k { color: var(--text-muted); font-size: 11px; }
    .foot-v { color: var(--text); font-size: 11px; font-weight: 500; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 128px; }

    /* Main Workspace */
    .main-col { flex: 1; min-width: 0; display: flex; flex-direction: column; background: transparent; }
    .topbar {
      height: 52px;
      border-bottom: 1px solid var(--border);
      background: rgba(3, 10, 24, 0.86);
      backdrop-filter: blur(12px);
      padding: 0 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .topbar-left { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; }
    .topbar-left > div { min-width: 0; width: 100%; }
    .view-heading { font-size: 15px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
    .view-sub { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .topbar-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: nowrap; }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      padding: 5px 10px;
      border-radius: 999px;
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      white-space: nowrap;
    }
    .pill.green { color: #86efac; background: var(--green-soft); border-color: rgba(34, 197, 94, 0.25); }
    .pill.amber { color: #fde047; background: var(--amber-soft); border-color: rgba(234, 179, 8, 0.25); }
    .pill.blue { color: #93c5fd; background: var(--accent-soft); border-color: rgba(59, 130, 246, 0.28); }
    .pill.clickable { cursor: pointer; }
    .pill.clickable:hover { border-color: var(--border-strong); color: var(--text); }

    .status-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

    .workspace-body { flex: 1; padding: 16px 20px; max-width: 1520px; width: 100%; margin: 0 auto; }
    .view-pane { display: none; scroll-margin-top: 64px; }
    .view-pane.active { display: block; }
    .workspace-body.mode-all { display: flex; flex-direction: column; gap: 16px; }
    .workspace-body.mode-all .view-pane { display: block; }

    /* Single-Screen Stark 3x2 Cockpit Grid on Desktop */
    @media (min-width: 1160px) {
      .workspace-body.mode-all {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        grid-template-rows: repeat(2, minmax(0, 1fr));
        height: calc(100vh - 52px);
        max-width: none;
        padding: 10px 12px;
        gap: 10px;
        overflow: hidden;
      }
      .workspace-body.mode-all .view-pane {
        height: 100%;
        min-height: 0;
        overflow-y: auto;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--bg-surface);
        backdrop-filter: blur(12px);
        box-shadow: inset 0 1px 0 rgba(125, 211, 252, 0.14), 0 8px 28px rgba(2, 8, 23, 0.48);
        padding: 10px 12px;
      }
      .workspace-body.mode-all #view-research { order: 1; }
      .workspace-body.mode-all #view-world { order: 2; }
      .workspace-body.mode-all #view-osint { order: 3; }
      .workspace-body.mode-all #view-chat { order: 4; }
      .workspace-body.mode-all #view-docs { order: 5; }
      .workspace-body.mode-all #view-rules { order: 6; }

      .workspace-body.mode-all .view-pane > .card,
      .workspace-body.mode-all .grid-chat > .card,
      .workspace-body.mode-all .grid-world > .card,
      .workspace-body.mode-all .grid-osint > .card,
      .workspace-body.mode-all .grid-docs > .card,
      .workspace-body.mode-all .grid-2 > .card {
        background: transparent;
        border: none;
        box-shadow: none;
        padding: 0;
      }
      .workspace-body.mode-all .grid-chat,
      .workspace-body.mode-all .grid-world,
      .workspace-body.mode-all .grid-osint,
      .workspace-body.mode-all .grid-2,
      .workspace-body.mode-all .grid-docs {
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .workspace-body.mode-all .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        margin-bottom: 8px;
      }
      .workspace-body.mode-all .kpi-card { padding: 7px 9px; }
      .workspace-body.mode-all .kpi-val { font-size: 14px; margin-top: 2px; }
      .workspace-body.mode-all .kpi-meta { font-size: 10.5px; margin-top: 1px; }
      .workspace-body.mode-all .geo-frame { height: 210px; }
      .workspace-body.mode-all #ontologyNetwork { height: 210px; }
      .workspace-body.mode-all .panel-tall { height: auto; min-height: 0; }
      .workspace-body.mode-all .chat-log { height: 150px; min-height: 120px; margin-bottom: 8px; }
      .workspace-body.mode-all textarea.code-input { min-height: 95px !important; }
      .workspace-body.mode-all .feed-list { max-height: 165px; }
      .workspace-body.mode-all .card-head { margin-bottom: 8px; }
      .workspace-body.mode-all .card-desc { display: none; }
    }
    .dossier-hero { display: flex; gap: 16px; align-items: flex-start; margin-bottom: 14px; flex-wrap: wrap; }
    .dossier-photo { width: 88px; height: 88px; object-fit: cover; border-radius: 10px; border: 1px solid var(--border-strong); background: var(--bg-elevated); flex-shrink: 0; }
    .section-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-bottom: 10px; }
    .doc-quote { background: var(--bg-input); border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: var(--radius-sm); padding: 9px 11px; font-size: 12px; color: var(--text-secondary); }
    .doc-quote a { color: #38bdf8; text-decoration: none; font-weight: 500; }
    .doc-quote a:hover { text-decoration: underline; }

    /* Cards & Grids */
    .card {
      background: var(--bg-surface);
      border: 1px solid var(--border);
      backdrop-filter: blur(12px);
      box-shadow: inset 0 1px 0 rgba(125, 211, 252, 0.12), 0 8px 26px rgba(2, 8, 23, 0.42);
      border-radius: var(--radius);
      padding: 15px 17px;
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .card-title { font-size: 14px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
    .card-desc { font-size: 12px; color: var(--text-muted); margin-top: 2px; }

    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
    .kpi-card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; }
    .kpi-label { font-size: 12px; font-weight: 500; color: var(--text-muted); }
    .kpi-val { font-size: 20px; font-weight: 600; color: var(--text); margin-top: 6px; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
    .kpi-meta { font-size: 12px; color: var(--text-secondary); margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .grid-chat { display: grid; grid-template-columns: 1.2fr 1fr; gap: 16px; align-items: stretch; }
    .grid-world { display: grid; grid-template-columns: 1.6fr 1fr; gap: 16px; align-items: start; }
    .grid-osint { display: grid; grid-template-columns: 1fr 1.15fr; gap: 16px; align-items: start; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
    .grid-docs { display: grid; grid-template-columns: 1.45fr 1fr; gap: 16px; align-items: start; }

    /* Form Controls */
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .grow { flex: 1; min-width: 180px; }
    input, select, textarea {
      background: var(--bg-input);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: var(--radius-sm);
      padding: 8px 12px;
      font-family: var(--sans);
      font-size: 13px;
      outline: none;
      transition: border-color 0.12s;
    }
    textarea.code-input, input.mono-input { font-family: var(--mono); font-size: 12.5px; line-height: 1.55; }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); }
    input::placeholder, textarea::placeholder { color: var(--text-muted); }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: var(--accent);
      color: #ffffff;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      padding: 8px 14px;
      font-family: var(--sans);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.12s, border-color 0.12s, opacity 0.12s;
    }
    .btn:hover { background: var(--accent-hover); }
    .btn.secondary { background: var(--bg-elevated); color: var(--text); border-color: var(--border-strong); }
    .btn.secondary:hover { background: var(--bg-hover); }
    .btn.ghost { background: transparent; color: var(--text-secondary); border-color: transparent; padding: 6px 10px; font-size: 12px; }
    .btn.ghost:hover { background: var(--bg-elevated); color: var(--text); }
    .btn.danger { background: var(--red-soft); color: #fca5a5; border-color: rgba(239, 68, 68, 0.25); padding: 4px 9px; font-size: 12px; }
    .btn.danger:hover { background: rgba(239, 68, 68, 0.2); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }

    .segmented {
      display: inline-flex;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 2px;
      gap: 2px;
    }
    .seg-btn {
      border: none;
      background: transparent;
      color: var(--text-secondary);
      font-family: var(--sans);
      font-size: 12px;
      font-weight: 500;
      padding: 5px 11px;
      border-radius: 6px;
      cursor: pointer;
    }
    .seg-btn.active { background: var(--bg-elevated); color: var(--text); border: 1px solid var(--border); }

    /* Chat & Sandbox */
    .panel-tall { display: flex; flex-direction: column; height: calc(100vh - 104px); min-height: 580px; }
    .chat-prompts { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
    .prompt-chip {
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      font-size: 12px;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
    }
    .prompt-chip:hover { border-color: var(--border-strong); color: var(--text); }

    .chat-log {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      background: var(--bg-app);
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 12px;
    }
    .msg {
      padding: 10px 13px;
      border-radius: 9px;
      font-size: 13px;
      line-height: 1.55;
      max-width: 90%;
      word-break: break-word;
    }
    .msg.user {
      align-self: flex-end;
      background: #1e293b;
      border: 1px solid #334155;
      color: #f8fafc;
    }
    .msg.joya {
      align-self: flex-start;
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      color: #e4e4e7;
    }
    .msg-meta { font-size: 11px; font-weight: 500; color: var(--text-muted); margin-bottom: 4px; display: flex; gap: 8px; align-items: center; }
    .msg-body { white-space: pre-wrap; }
    .msg-body code { font-family: var(--mono); font-size: 12px; background: rgba(255,255,255,0.06); padding: 1px 5px; border-radius: 4px; }

    .out-box {
      background: var(--bg-app);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.55;
      color: #d4d4d8;
      white-space: pre-wrap;
      word-break: break-word;
      overflow-y: auto;
    }

    /* World Map & 3D Globe */
    .geo-frame {
      position: relative;
      background: var(--bg-app);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      height: 430px;
    }
    canvas#radarCanvas { width: 100%; height: 100%; display: block; }
    #globeWrap { width: 100%; height: 100%; display: none; position: relative; background: #020a18; }
    #globeCanvas { width: 100%; height: 100%; }
    .globe-overlay {
      position: absolute;
      left: 12px;
      bottom: 12px;
      background: rgba(17, 17, 21, 0.88);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 11px;
      font-size: 11.5px;
      color: var(--text-secondary);
      pointer-events: none;
    }
    .legend { display: flex; gap: 16px; flex-wrap: wrap; font-size: 12px; color: var(--text-secondary); margin-top: 10px; align-items: center; }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .swatch { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }

    .feed-list { max-height: 455px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .feed-item {
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 12.5px;
    }
    .feed-title { font-weight: 500; color: var(--text); }
    .feed-sub { font-size: 11.5px; color: var(--text-secondary); margin-top: 2px; font-family: var(--mono); }

    /* OSINT & Graph */
    .intel-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .mini-card { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; }
    .mini-k { font-size: 11px; color: var(--text-muted); }
    .mini-v { font-size: 14px; font-weight: 600; color: var(--text); margin-top: 3px; word-break: break-word; }
    .mini-s { font-size: 11.5px; color: var(--text-secondary); margin-top: 2px; }

    #ontologyNetwork {
      width: 100%;
      height: 440px;
      background: var(--bg-app);
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .graph-inspector {
      margin-top: 10px;
      padding: 9px 12px;
      background: var(--bg-elevated);
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 12px;
      color: var(--text-secondary);
    }

    /* Setup / Rules / Keys */
    .kv-list { display: flex; flex-direction: column; }
    .kv-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 9px 0;
      border-bottom: 1px solid var(--border);
      font-size: 12.5px;
    }
    .kv-row:last-child { border-bottom: none; }
    .kv-key { color: var(--text-secondary); }
    .kv-val { font-weight: 500; font-family: var(--mono); font-size: 11.5px; }

    .keys-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; }
    table.keys-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    table.keys-table th {
      text-align: left;
      font-size: 11px;
      font-weight: 600;
      color: var(--text-muted);
      background: var(--bg-elevated);
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
    }
    table.keys-table td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
      color: var(--text-secondary);
    }
    table.keys-table tr:last-child td { border-bottom: none; }
    table.keys-table code { font-family: var(--mono); font-size: 11.5px; color: var(--text); background: var(--bg-elevated); padding: 2px 6px; border-radius: 4px; border: 1px solid var(--border); }
    table.keys-table a { color: #60a5fa; text-decoration: none; font-weight: 500; }
    table.keys-table a:hover { text-decoration: underline; }

    /* Auth Overlay Modal */
    #authOverlay {
      position: fixed;
      inset: 0;
      background: rgba(9, 9, 11, 0.88);
      backdrop-filter: blur(6px);
      z-index: 99;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .auth-modal {
      max-width: 440px;
      width: 100%;
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      padding: 22px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.6);
    }

    .mobile-nav { display: none; border-bottom: 1px solid var(--border); background: var(--bg-sidebar); padding: 8px 14px; gap: 6px; overflow-x: auto; }
    @media (max-width: 1060px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-chat, .grid-world, .grid-osint, .grid-2, .grid-docs { grid-template-columns: 1fr; }
      .panel-tall { height: auto; min-height: 460px; }
    }
    @media (max-width: 820px) {
      .sidebar { display: none; }
      .mobile-nav { display: flex; }
      .workspace-body { padding: 14px; }
      .topbar { padding: 0 14px; }
    }
  </style>
</head>
<body>
  <div id="authOverlay">
    <div class="auth-modal">
      <div class="card-title" style="font-size:16px; margin-bottom:6px;">Operator Key Required</div>
      <p style="font-size:13px; color:var(--text-secondary); margin-bottom:14px;">
        This deployment has <code>RIYA_API_KEY</code> enabled. Enter your operator key to unlock OSINT, Sandbox execution, Rules, and Document compilation.
      </p>
      <div class="row" style="margin-bottom:8px;">
        <input id="apiKeyInput" type="password" class="grow mono-input" placeholder="Enter RIYA_API_KEY..." onkeydown="if(event.key==='Enter')unlockConsole()" />
        <button class="btn" onclick="unlockConsole()">Unlock</button>
      </div>
      <div id="authError" style="font-size:12px; color:#fca5a5;"></div>
    </div>
  </div>

  <div class="app-shell">
    <!-- Sidebar Navigation -->
    <aside class="sidebar">
      <div>
        <div class="brand-row">
          <div class="brand-mark">J</div>
          <div>
            <div class="brand-name">Joya</div>
            <div class="brand-tag">Intelligence Workspace</div>
          </div>
        </div>

        <div class="nav-group">
          <div class="nav-label">Unified Hub</div>
          <button class="nav-btn active" data-view="research" onclick="switchView('research', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <span>Deep Internet Research</span>
          </button>
          <button class="nav-btn" data-view="chat" onclick="switchView('chat', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>Assistant, Sandbox &amp; PDF</span>
          </button>
          <button class="nav-btn" data-view="world" onclick="switchView('world', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            <span>2D / 3D Live Simulation</span>
          </button>
          <button class="nav-btn" data-view="osint" onclick="switchView('osint', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 12 20 4"/></svg>
            <span>OSINT &amp; Entity Graph</span>
          </button>
          <button class="nav-btn" data-view="docs" onclick="switchView('docs', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>
            <span>Docs &amp; Proof PDF</span>
          </button>
          <button class="nav-btn" data-view="rules" onclick="switchView('rules', this)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span>Rules, Approvals &amp; Keys</span>
          </button>
        </div>
      </div>

      <div class="sidebar-foot">
        <div class="foot-meta">
          <div class="foot-row">
            <span class="foot-k">Operator</span>
            <span class="foot-v">Ajay Kumar AJ</span>
          </div>
          <div class="foot-row">
            <span class="foot-k">Provider</span>
            <span class="foot-v" id="sidebarProvider">${activeProvider}</span>
          </div>
          <div class="foot-row">
            <span class="foot-k">Tools</span>
            <span class="foot-v" id="sidebarTools">${toolsCount} active</span>
          </div>
          <div class="foot-row">
            <span class="foot-k">Access</span>
            <span class="foot-v" id="sidebarAuth">Checking...</span>
          </div>
        </div>
      </div>
    </aside>

    <!-- Main Workspace Column -->
    <div class="main-col">
      <!-- Mobile Nav -->
      <div class="mobile-nav">
        <button class="seg-btn active" data-view="research" onclick="switchView('research', this)">Deep Research</button>
        <button class="seg-btn" data-view="chat" onclick="switchView('chat', this)">Chat &amp; PDF</button>
        <button class="seg-btn" data-view="world" onclick="switchView('world', this)">2D / 3D</button>
        <button class="seg-btn" data-view="osint" onclick="switchView('osint', this)">OSINT</button>
        <button class="seg-btn" data-view="docs" onclick="switchView('docs', this)">Docs</button>
        <button class="seg-btn" data-view="rules" onclick="switchView('rules', this)">Rules</button>
      </div>

      <header class="topbar">
        <div class="topbar-left">
          <div>
            <div class="view-heading" id="topbarTitle">Joya Unified Command Workspace</div>
            <div class="view-sub" id="topbarSub">Deep public research, 2D/3D simulation, PDF reader, sandbox &amp; rules</div>
          </div>
        </div>
        <div class="topbar-right">
          <div class="segmented">
            <button id="btnLayoutAll" class="seg-btn active" onclick="setLayoutMode('all')">Stark Cockpit</button>
            <button id="btnLayoutFocus" class="seg-btn" onclick="setLayoutMode('focus')">Single Section</button>
          </div>
          <span class="pill green" id="secChip"><span class="status-dot"></span>SSRF &amp; Sandbox Guard</span>
          <button class="btn secondary" style="padding:5px 11px; font-size:12px;" onclick="refreshWorldTelemetry(true)">Refresh Telemetry</button>
        </div>
      </header>

      <main class="workspace-body mode-all" id="workspaceBody">
        <!-- VIEW 0: DEEP PUBLIC INTERNET RESEARCH (COMPLETE DOSSIER IN ONE PLACE) -->
        <section id="view-research" class="view-pane active">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Deep Public Internet Research</div>
                <div class="card-desc">Fuzzy entity resolution &bull; Full Wikipedia sections &bull; Live web article extraction &bull; News &amp; domain/GitHub intel in one view</div>
              </div>
              <div class="row" id="researchExportActions" style="display:none;">
                <button class="btn secondary" style="padding:5px 10px; font-size:12px;" onclick="exportResearchDossier('pdf')">Export PDF</button>
                <button class="btn secondary" style="padding:5px 10px; font-size:12px;" onclick="exportResearchDossier('docx')">Export DOCX</button>
              </div>
            </div>

            <div class="chat-prompts" style="margin-bottom:10px;">
              <button class="prompt-chip" onclick="runResearchPreset('Sai Pallavi')">Person: Sai Pallavi</button>
              <button class="prompt-chip" onclick="runResearchPreset('zerodha.com')">Company: zerodha.com</button>
              <button class="prompt-chip" onclick="runResearchPreset('Ajaykumar106')">Developer: Ajaykumar106</button>
              <button class="prompt-chip" onclick="runResearchPreset('India semiconductor mission 2026')">Topic: India Semiconductor 2026</button>
            </div>

            <div class="row" style="margin-bottom:14px;">
              <input id="researchQuery" class="grow" placeholder="Enter any person (e.g. Sai Pallavi), company, domain, or topic for full internet research..." onkeydown="if(event.key==='Enter')executeDeepResearch()" />
              <button id="researchBtn" class="btn" onclick="executeDeepResearch()">Research Everything</button>
            </div>

            <div id="researchResults">
              <div style="font-size:13px; color:var(--text-muted);">
                Enter any name, domain, or topic above to pull a structured dossier with Wikipedia sections, Wikidata matches, extracted full web passages, verified photos, and clickable source links in one view.
              </div>
            </div>
          </div>
        </section>

        <!-- VIEW 1: CHAT & SANDBOX / PDF READER -->
        <section id="view-chat" class="view-pane active">
          <div class="grid-chat">
            <div class="card panel-tall">
              <div class="card-head">
                <div>
                  <div class="card-title">Joya Assistant</div>
                  <div class="card-desc">Grounded tool agent &bull; Custom rules &amp; vector memory active</div>
                </div>
                <div class="row">
                  <span class="pill blue" id="chatProviderTag">${model}</span>
                  <button class="btn ghost" onclick="clearChat()">Clear</button>
                </div>
              </div>

              <div class="chat-prompts">
                <button class="prompt-chip" onclick="usePrompt('Summarize live ISS orbital position and top global seismic events right now.')">Live ISS &amp; Seismic Brief</button>
                <button class="prompt-chip" onclick="usePrompt('Run a public OSINT check on zerodha.com and summarize its mail &amp; TLS setup.')">Check zerodha.com</button>
                <button class="prompt-chip" onclick="usePrompt('List my active priority rules and verify system health.')">Verify Rules &amp; Health</button>
              </div>

              <div class="chat-log" id="chatLog">
                <div class="msg joya">
                  <div class="msg-meta">Joya &bull; Ready</div>
                  <div class="msg-body">Joya online hai, Ajay. Koi fluff nahi — live research, OSINT, telemetry ya task command bhejiye.</div>
                </div>
              </div>

              <div class="row">
                <input id="chatInput" class="grow" placeholder="Ask Joya to research, analyze, or execute a tool..." onkeydown="if(event.key==='Enter')sendChat()" />
                <button id="chatBtn" class="btn" onclick="sendChat()">Send</button>
              </div>
            </div>

            <div class="card panel-tall">
              <div class="card-head">
                <div>
                  <div class="card-title" id="toolPaneTitle">Code Sandbox</div>
                  <div class="card-desc" id="toolPaneSub">Executes inside isolated <code>riya_sandbox</code> directory (secrets stripped)</div>
                </div>
                <div class="row">
                  <div class="segmented">
                    <button id="btnToolSandbox" class="seg-btn active" onclick="setToolTab('sandbox')">Code Sandbox</button>
                    <button id="btnToolPdf" class="seg-btn" onclick="setToolTab('pdf')">PDF Reader</button>
                  </div>
                  <select id="sbLang" style="padding:5px 10px; font-size:12px;">
                    <option value="javascript">JavaScript (Node)</option>
                    <option value="python">Python 3</option>
                  </select>
                </div>
              </div>

              <div id="paneSandbox" style="display:flex; flex-direction:column; flex:1;">
                <textarea id="sbCode" class="code-input" style="width:100%; flex:1; min-height:230px; resize:none; margin-bottom:10px;">const samples = [142.5, 198.2, 231.9, 289.4];
const growthPct = (((samples[3] - samples[0]) / samples[0]) * 100).toFixed(2);
console.log(JSON.stringify({
  samples: samples.length,
  growthPct: Number(growthPct),
  cwd: process.cwd(),
  status: 'verified'
}, null, 2));</textarea>

                <div class="row" style="justify-content:space-between; margin-bottom:10px;">
                  <span style="font-size:12px; color:var(--text-muted);">Timeout: 7,000 ms</span>
                  <div class="row">
                    <button class="btn ghost" onclick="document.getElementById('sbOutput').textContent='Sandbox idle.'">Clear Output</button>
                    <button id="sbBtn" class="btn" onclick="runSandbox()">Run Code</button>
                  </div>
                </div>

                <pre id="sbOutput" class="out-box" style="height:175px;">Sandbox idle. Click "Run Code" to execute in riya_sandbox.</pre>
              </div>

              <div id="panePdfReader" style="display:none; flex-direction:column; flex:1; gap:10px;">
                <div class="row">
                  <input id="pdfFileInput" type="file" accept="application/pdf,.pdf" class="grow" style="padding:6px 10px;" />
                </div>
                <div class="row">
                  <input id="pdfQuestionInput" class="grow" placeholder="Optional: Ask a question about this PDF (cites Page X)..." onkeydown="if(event.key==='Enter')readUploadedPdf()" />
                  <button id="pdfReadBtn" class="btn" onclick="readUploadedPdf()">Read PDF</button>
                </div>
                <pre id="pdfReadOutput" class="out-box" style="flex:1; min-height:290px;">Select any .pdf file to extract page-by-page text and ask grounded questions.</pre>
              </div>
            </div>
          </div>
        </section>

        <!-- VIEW 2: WORLD TELEMETRY (2D MAP + TOGGLEABLE 3D GLOBE) -->
        <section id="view-world" class="view-pane">
          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">ISS Orbital Position</div>
              <div class="kpi-val" id="kpiIssCoords">Loading...</div>
              <div class="kpi-meta" id="kpiIssMeta">api.wheretheiss.at</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Active ADS-B Aircraft</div>
              <div class="kpi-val" id="kpiFlights">--</div>
              <div class="kpi-meta" id="kpiFlightsSub">OpenSky / ADS-B feed</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Seismic Events (24h M2.5+)</div>
              <div class="kpi-val" id="kpiQuakes">--</div>
              <div class="kpi-meta" id="kpiQuakeTop">earthquake.usgs.gov</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">India Macro &amp; Graph</div>
              <div class="kpi-val" id="kpiMacro">--</div>
              <div class="kpi-meta" id="kpiOntology">Ontology nodes: --</div>
            </div>
          </div>

          <div class="grid-world">
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Live Geospatial Map</div>
                  <div class="card-desc">Real-time orbital, aviation, seismic, and weather telemetry via <code>/api/world-telemetry</code></div>
                </div>
                <div class="row">
                  <div class="segmented">
                    <button id="btnMode2d" class="seg-btn active" onclick="setWorldMode('2d')">2D Map</button>
                    <button id="btnMode3d" class="seg-btn" onclick="setWorldMode('3d')">3D Globe</button>
                  </div>
                  <span class="pill" id="local3dBadge">Viewer 4173: Checking</span>
                </div>
              </div>

              <div class="geo-frame">
                <canvas id="radarCanvas" width="900" height="430"></canvas>
                <div id="globeWrap">
                  <div id="globeCanvas"></div>
                  <div class="globe-overlay" id="globeOverlay">Drag to rotate &bull; Scroll to zoom &bull; Three.js WebGL</div>
                </div>
              </div>

              <div class="legend">
                <span class="legend-item"><span class="swatch" style="background:#38bdf8;"></span>ISS Orbit</span>
                <span class="legend-item"><span class="swatch" style="background:#f59e0b;"></span>Live Flights</span>
                <span class="legend-item"><span class="swatch" style="background:#ef4444;"></span>Earthquakes M2.5+</span>
                <span class="legend-item"><span class="swatch" style="background:#22c55e;"></span>Weather Hubs</span>
              </div>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Live Sensor Stream</div>
                  <div class="card-desc" id="telUpdated">Waiting for telemetry...</div>
                </div>
              </div>
              <div class="feed-list" id="telemetryFeed">Loading public sensor feeds...</div>
            </div>
          </div>
        </section>

        <!-- VIEW 3: OSINT RECON + EMBEDDED ENTITY GRAPH -->
        <section id="view-osint" class="view-pane">
          <div class="card" style="margin-bottom:16px;">
            <div class="card-head" style="margin-bottom:10px;">
              <div>
                <div class="card-title">Public OSINT Reconnaissance</div>
                <div class="card-desc">GitHub &bull; DNS / MX / SPF / DMARC &bull; Live TLS &bull; RDAP &bull; Gravatar &bull; Wikipedia / Wikidata &amp; News</div>
              </div>
            </div>

            <div class="chat-prompts" style="margin-bottom:10px;">
              <button class="prompt-chip" onclick="runOsintPreset('Ajaykumar106', 'developer')">GitHub: Ajaykumar106</button>
              <button class="prompt-chip" onclick="runOsintPreset('zerodha.com', 'company')">Domain: zerodha.com</button>
              <button class="prompt-chip" onclick="runOsintPreset('torvalds@linux-foundation.org', 'email')">Email: torvalds@linux-foundation.org</button>
              <button class="prompt-chip" onclick="runOsintPreset('Elon Musk', 'entity')">Entity: Elon Musk</button>
            </div>

            <div class="row">
              <input id="osintTarget" class="grow" placeholder="Enter GitHub username, domain (zerodha.com), email, or public person/company..." onkeydown="if(event.key==='Enter')executeOsint()" />
              <select id="osintType">
                <option value="auto">Auto Detect</option>
                <option value="developer">GitHub Developer</option>
                <option value="company">Company / Domain</option>
                <option value="email">Email Footprint</option>
                <option value="entity">Public Entity / Person</option>
              </select>
              <button id="osintBtn" class="btn" onclick="executeOsint()">Run Recon</button>
            </div>
          </div>

          <div class="grid-osint">
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Intelligence Dossier</div>
                  <div class="card-desc">Structured public verification output</div>
                </div>
              </div>
              <div id="osintCards" class="intel-cards"></div>
              <div id="osintDossier" style="margin-bottom:10px;"></div>
              <details style="font-size:12px; color:var(--text-muted);">
                <summary style="cursor:pointer; color:var(--text-secondary);">Raw OSINT JSON</summary>
                <pre id="osintOutput" class="out-box" style="height:260px; margin-top:8px;">Select a preset or enter a public target above to run OSINT verification.</pre>
              </details>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Entity Relationship Graph</div>
                  <div class="card-desc">Interactive Vis-Network topology synced with OSINT discoveries</div>
                </div>
                <span class="pill" id="graphStatsBadge">Loading graph...</span>
              </div>
              <div class="row" style="margin-bottom:10px;">
                <input id="graphQueryInput" class="grow" placeholder="Filter entities or relations (e.g. Gemini, Render, zerodha)..." onkeydown="if(event.key==='Enter')loadOntologyGraph(true)" />
                <button class="btn secondary" onclick="loadOntologyGraph(true)">Filter</button>
                <button class="btn ghost" onclick="resetOntologyGraph()">Reset</button>
                <button class="btn ghost" onclick="fitOntologyGraph()">Fit</button>
              </div>
              <div id="ontologyNetwork"></div>
              <div class="graph-inspector" id="graphSelectedNode">Click any node in the graph to inspect its metadata and relationships.</div>
            </div>
          </div>
        </section>

        <!-- VIEW 4: DOCS / SHEETS / PDF COMPILER + PROOF PDF -->
        <section id="view-docs" class="view-pane">
          <div class="grid-docs">
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Document, Spreadsheet &amp; PDF Compiler</div>
                  <div class="card-desc">Generates real downloadable binaries via <code>/api/doc-compile</code> (.pdf, .docx, .xlsx)</div>
                </div>
              </div>

              <div class="row" style="margin-bottom:8px;">
                <select id="docFormat" class="grow" onchange="toggleDocFields()">
                  <option value="pdf">PDF Report (.pdf)</option>
                  <option value="docx">Word Document (.docx)</option>
                  <option value="xlsx">Excel Spreadsheet (.xlsx)</option>
                </select>
                <select id="docStyle" class="grow">
                  <option value="modern">Theme: Modern Executive</option>
                  <option value="dark_hud">Theme: Dark Slate</option>
                  <option value="magazine">Theme: Magazine</option>
                  <option value="wordpad">Theme: WordPad Clean</option>
                  <option value="minimal">Theme: Minimalist</option>
                </select>
              </div>
              <div class="row" style="margin-bottom:10px;">
                <input id="docTitle" class="grow" value="Q4 Operational Intelligence Briefing" placeholder="Document Title..." />
                <button id="docBtn" class="btn" onclick="compileDocument()">Compile &amp; Download</button>
              </div>

              <textarea id="docBody" class="code-input" rows="13" style="width:100%; margin-bottom:10px;"># Executive Summary
Live intelligence feeds verified via Joya Workspace.

## Key Operational Vectors
- OpenSky ADS-B transponder telemetry active
- USGS M2.5+ global seismic feed nominal
- Domain TLS + RDAP verification operational

## Recommendations
- Enforce RIYA_API_KEY on public Render deployment
- Keep custom rules synced in Neon pgvector</textarea>

              <pre id="docStatus" class="out-box" style="max-height:90px;">Ready. Compiled files download directly from /api/doc-compile.</pre>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Verified Capabilities Report</div>
                  <div class="card-desc">Executive proof PDF served from <code>/api/proof-pdf</code></div>
                </div>
                <span class="pill" id="proofPdfStatus">Checking...</span>
              </div>

              <p style="font-size:13px; color:var(--text-secondary); margin-bottom:12px;">
                A compiled multi-page PDF documenting everything verified in this workspace with zero exaggeration:
              </p>
              <div class="kv-list" style="margin-bottom:16px;">
                <div class="kv-row"><span class="kv-key">Operator Key &amp; 11 God's Eye Keys</span><span class="kv-val">Exact URLs &amp; Tiers</span></div>
                <div class="kv-row"><span class="kv-key">Live API &amp; Test Results</span><span class="kv-val">Verified Outputs</span></div>
                <div class="kv-row"><span class="kv-key">Technical &amp; Legal Boundaries</span><span class="kv-val">Public OSINT Only</span></div>
                <div class="kv-row"><span class="kv-key">Workspace UI Screenshots</span><span class="kv-val">Embedded PNGs</span></div>
              </div>

              <button id="proofPdfBtn" class="btn" style="width:100%;" onclick="downloadProofPdf()">Download Verified Capabilities PDF</button>
              <div id="proofPdfMsg" style="font-size:12px; color:var(--text-muted); margin-top:10px;"></div>
            </div>
          </div>
        </section>

        <!-- VIEW 5: AJAY'S CUSTOM RULES & OPERATOR KEY / API SETUP -->
        <section id="view-rules" class="view-pane">
          <div class="grid-2" style="margin-bottom:16px;">
            <!-- Left: Priority Rules + Vector Memories -->
            <div style="display:flex; flex-direction:column; gap:16px;">
              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">Ajay's Priority Rules</div>
                    <div class="card-desc">Injected at highest priority into Joya's system prompt across Web and Telegram</div>
                  </div>
                  <button class="btn secondary" style="padding:5px 10px; font-size:12px;" onclick="loadRules()">Reload</button>
                </div>

                <div class="row" style="margin-bottom:12px;">
                  <input id="newRuleInput" class="grow" placeholder="Add a mandatory rule (e.g. Always cite primary URLs)..." onkeydown="if(event.key==='Enter')addRule()" />
                  <button class="btn" onclick="addRule()">Add Rule</button>
                </div>
                <div id="rulesList" class="feed-list" style="max-height:270px;">Loading active rules...</div>
              </div>

              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">Recent Vector Memories</div>
                    <div class="card-desc">Persisted in Neon PostgreSQL pgvector (<code>/api/memories</code>)</div>
                  </div>
                </div>
                <pre id="memBox" class="out-box" style="max-height:190px;">Loading memory snapshot...</pre>
              </div>
            </div>

            <!-- Right: Operator Key (RIYA_API_KEY) + Server Providers + Security -->
            <div style="display:flex; flex-direction:column; gap:16px;">
              <div class="card">
                <div class="card-head" style="flex-wrap:nowrap; align-items:flex-start;">
                  <div style="min-width:0;">
                    <div class="card-title">Operator Key Setup (<code>RIYA_API_KEY</code>)</div>
                    <div class="card-desc">Protect admin, OSINT, sandbox, rules, and document endpoints</div>
                  </div>
                  <span class="pill" id="authModeBadge" style="flex-shrink:0;">Checking...</span>
                </div>

                <p style="font-size:12.5px; color:var(--text-secondary); margin-bottom:12px;">
                  <strong>What is <code>RIYA_API_KEY</code>?</strong> It is <em>not</em> an external vendor API key. It is a secret passphrase that <strong>you create yourself</strong> and set in your server environment (<code>.env</code> or Render &rarr; Environment Variables). When unset, Joya runs in rate-limited open mode for local use. When set, every protected endpoint requires it via <code>x-api-key</code> or <code>Authorization: Bearer</code>.
                </p>

                <div class="row" style="margin-bottom:8px;">
                  <input id="settingsApiKeyInput" type="password" class="grow mono-input" placeholder="Paste RIYA_API_KEY for this session..." />
                  <button class="btn" onclick="saveSessionApiKey()">Verify &amp; Save</button>
                  <button class="btn secondary" onclick="clearSessionApiKey()">Clear</button>
                </div>
                <div id="settingsAuthMsg" style="font-size:12px; color:var(--text-muted);"></div>
              </div>

              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">Joya Backend Providers &amp; Security Guards</div>
                    <div class="card-desc">Live configuration from <code>/api/models</code> and <code>/api/console/status</code></div>
                  </div>
                </div>
                <div class="kv-list" id="serverProvidersList">
                  <div class="kv-row"><span class="kv-key">Loading provider configuration...</span><span class="kv-val">--</span></div>
                </div>
                <div class="kv-list" style="margin-top:8px; border-top:1px solid var(--border); padding-top:8px;">
                  <div class="kv-row"><span class="kv-key">SSRF Guard (Private IPs &amp; Cloud Metadata)</span><span class="kv-val" style="color:#86efac;">Enforced</span></div>
                  <div class="kv-row"><span class="kv-key">Code Sandbox Directory</span><span class="kv-val" style="color:#86efac;">Isolated (riya_sandbox)</span></div>
                  <div class="kv-row"><span class="kv-key">GitHub Path Traversal (.env / ..)</span><span class="kv-val" style="color:#86efac;">Blocked</span></div>
                  <div class="kv-row"><span class="kv-key">Private PII / Copyright Bypass</span><span class="kv-val" style="color:#fca5a5;">Disabled (Public OSINT Only)</span></div>
                </div>
              </div>
            </div>
          </div>

          <!-- Human Approval Gate & Live Audit Log -->
          <div class="grid-2" style="margin-bottom:16px;">
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Approval Queue (High-Impact Guard)</div>
                  <div class="card-desc">Requires operator Approve / Reject decision (<code>/api/approvals</code>)</div>
                </div>
                <button class="btn secondary" style="padding:5px 10px; font-size:12px;" onclick="requestSampleApproval()">Queue Check</button>
              </div>
              <div id="approvalsList" class="feed-list" style="max-height:210px;">No pending approval requests.</div>
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">Tool Execution Audit Log</div>
                  <div class="card-desc">Recorded live calls across Research, OSINT, PDF Reader, and Sandbox</div>
                </div>
                <button class="btn secondary" style="padding:5px 10px; font-size:12px;" onclick="loadAuditAndApprovals()">Refresh</button>
              </div>
              <div id="auditLogList" class="feed-list" style="max-height:210px;">Loading audit entries...</div>
            </div>
          </div>

          <!-- 11 God's Eye View Keys Reference -->
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">God's Eye View — 11 Optional External API Keys</div>
                <div class="card-desc">
                  These 11 keys belong to the separate <code>gods-eye-view</code> spatial app (not Joya's <code>RIYA_API_KEY</code>). <code>FIRMS_MAP_KEY</code> is already configured in its <code>.env</code>, and <code>GOOGLE_MAPS_SERVER_API_KEY</code> is an optional hidden server key.
                </div>
              </div>
            </div>
            <div class="keys-table-wrap">
              <table class="keys-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Service</th>
                    <th>Environment Variable</th>
                    <th>Pricing Tier</th>
                    <th>What It Unlocks</th>
                    <th>Official Signup Link</th>
                  </tr>
                </thead>
                <tbody id="godsEyeKeysBody"></tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <script>
    const CONTINENTS = ${polygonsJson};
    const GODS_EYE_KEYS = ${godsEyeKeysJson};
    const SELF_URL = ${JSON.stringify(selfUrl)};
    const VIEW_META = {
      all: { title: 'Joya Unified Command Workspace', sub: 'Deep public internet research, 2D/3D telemetry simulation, PDF reader, code sandbox, and rules in one view' },
      research: { title: 'Deep Internet Research', sub: 'Fuzzy Wikipedia resolution, full article extraction, news, and public entity verification' },
      chat: { title: 'Assistant, Sandbox & PDF', sub: 'Grounded operator chat alongside isolated code runner and page-cited PDF reader' },
      world: { title: '2D / 3D Live Simulation', sub: 'Live ISS orbit, ADS-B aircraft, USGS seismic activity, and interactive Three.js 3D Globe' },
      osint: { title: 'OSINT & Entity Graph', sub: 'Public domain, GitHub, email, and entity verification with live topology' },
      docs: { title: 'Docs & Proof PDF', sub: 'Compile downloadable PDF, DOCX, and XLSX briefings or fetch the Verified Capabilities PDF' },
      rules: { title: 'Rules, Approvals & Keys', sub: 'Priority custom rules, approval queue, tool audit log, and API key setup' }
    };

    let apiKey = sessionStorage.getItem('joya_api_key') || '';
    let chatHistory = [];
    let latestTelemetry = null;
    let latestDossier = null;
    let layoutMode = 'all';
    let worldMode = '2d';
    let globeState = null;
    let ontologyNetwork = null;
    let telemetryLoaded = false;
    let graphLoaded = false;

    function esc(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function formatChatText(raw) {
      let safe = esc(raw);
      safe = safe.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
      safe = safe.replace(/\`([^\`]+)\`/g, '<code>$1</code>');
      return safe;
    }

    function authHeaders(extra = {}) {
      const h = { 'Content-Type': 'application/json', ...extra };
      if (apiKey) h['x-api-key'] = apiKey;
      return h;
    }

    function setLayoutMode(mode) {
      layoutMode = mode === 'focus' ? 'focus' : 'all';
      const body = document.getElementById('workspaceBody');
      body.classList.toggle('mode-all', layoutMode === 'all');
      document.getElementById('btnLayoutAll').classList.toggle('active', layoutMode === 'all');
      document.getElementById('btnLayoutFocus').classList.toggle('active', layoutMode === 'focus');
      if (layoutMode === 'all') {
        document.getElementById('topbarTitle').textContent = VIEW_META.all.title;
        document.getElementById('topbarSub').textContent = VIEW_META.all.sub;
        if (worldMode === '2d' && latestTelemetry) drawRadar(latestTelemetry);
        else if (worldMode === '3d') resizeGlobe();
      }
    }

    function switchView(viewId, triggerBtn) {
      document.querySelectorAll('.nav-btn, .mobile-nav .seg-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-view') === viewId);
      });

      const targetPane = document.getElementById('view-' + viewId);
      if (layoutMode === 'all') {
        if (targetPane) targetPane.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        document.querySelectorAll('.view-pane').forEach(p => p.classList.remove('active'));
        if (targetPane) targetPane.classList.add('active');
        const meta = VIEW_META[viewId] || VIEW_META.research;
        document.getElementById('topbarTitle').textContent = meta.title;
        document.getElementById('topbarSub').textContent = meta.sub;
      }

      if (viewId === 'world') {
        if (!telemetryLoaded) refreshWorldTelemetry();
        else if (worldMode === '2d' && latestTelemetry) drawRadar(latestTelemetry);
        else if (worldMode === '3d') resizeGlobe();
      }
      if (viewId === 'osint' && !graphLoaded) {
        loadOntologyGraph(false);
      }
      if (viewId === 'docs') {
        checkProofPdfStatus();
      }
      if (viewId === 'rules') {
        loadRules();
        loadMemories();
        loadProviderStatus();
        loadAuditAndApprovals();
      }
    }

    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/console/status');
        const d = await res.json();
        document.getElementById('sidebarProvider').textContent = d.activeProvider || 'Standby';
        document.getElementById('sidebarTools').textContent = (d.toolsCount ?? 0) + ' active';
        if (d.model) document.getElementById('chatProviderTag').textContent = d.model + ' · ' + (d.activeProvider || 'Standby');

        const authBadge = document.getElementById('authModeBadge');
        const sideAuth = document.getElementById('sidebarAuth');
        updateProofPdfBadge(Boolean(d.proofPdfReady));

        if (d.authRequired) {
          authBadge.textContent = 'RIYA_API_KEY Active';
          authBadge.className = 'pill amber';
          if (!apiKey) {
            sideAuth.textContent = 'Locked';
            document.getElementById('secChip').innerHTML = '<span class="status-dot"></span>Key Required';
            document.getElementById('secChip').className = 'pill amber';
            document.getElementById('authOverlay').style.display = 'flex';
            return false;
          }
          const verify = await fetch('/api/console/verify', { method: 'POST', headers: authHeaders() });
          if (!verify.ok) {
            sessionStorage.removeItem('joya_api_key');
            apiKey = '';
            sideAuth.textContent = 'Locked';
            document.getElementById('authOverlay').style.display = 'flex';
            return false;
          }
          sideAuth.textContent = 'Authenticated';
          authBadge.textContent = 'Authenticated';
          authBadge.className = 'pill green';
          document.getElementById('secChip').innerHTML = '<span class="status-dot"></span>Authenticated';
          document.getElementById('secChip').className = 'pill green';
          document.getElementById('settingsApiKeyInput').value = apiKey;
        } else {
          sideAuth.textContent = 'Open (Rate-Limited)';
          authBadge.textContent = 'Open Mode (Key Unset)';
          authBadge.className = 'pill';
        }
        return true;
      } catch (_) {
        return true;
      }
    }

    async function unlockConsole() {
      const val = document.getElementById('apiKeyInput').value.trim();
      if (!val) return;
      apiKey = val;
      const res = await fetch('/api/console/verify', { method: 'POST', headers: authHeaders() });
      if (res.ok) {
        sessionStorage.setItem('joya_api_key', apiKey);
        document.getElementById('authOverlay').style.display = 'none';
        document.getElementById('settingsApiKeyInput').value = apiKey;
        await checkAuthStatus();
        refreshWorldTelemetry(true);
        loadRules();
      } else {
        apiKey = '';
        document.getElementById('authError').textContent = 'Invalid RIYA_API_KEY. Please verify and try again.';
      }
    }

    async function saveSessionApiKey() {
      const val = document.getElementById('settingsApiKeyInput').value.trim();
      const msgEl = document.getElementById('settingsAuthMsg');
      if (!val) {
        msgEl.textContent = 'Enter a key first.';
        return;
      }
      const prev = apiKey;
      apiKey = val;
      try {
        const res = await fetch('/api/console/verify', { method: 'POST', headers: authHeaders() });
        if (res.ok) {
          sessionStorage.setItem('joya_api_key', apiKey);
          msgEl.style.color = '#86efac';
          msgEl.textContent = 'Key verified and saved for this browser session.';
          await checkAuthStatus();
        } else {
          apiKey = prev;
          msgEl.style.color = '#fca5a5';
          msgEl.textContent = 'Server rejected key (HTTP ' + res.status + ').';
        }
      } catch (e) {
        apiKey = prev;
        msgEl.style.color = '#fca5a5';
        msgEl.textContent = 'Verification failed: ' + e.message;
      }
    }

    function clearSessionApiKey() {
      sessionStorage.removeItem('joya_api_key');
      apiKey = '';
      document.getElementById('settingsApiKeyInput').value = '';
      const msgEl = document.getElementById('settingsAuthMsg');
      msgEl.style.color = 'var(--text-muted)';
      msgEl.textContent = 'Session key cleared.';
      checkAuthStatus();
    }

    // ── VIEW 1: CHAT & SANDBOX ────────────────────────────────────────────────
    function usePrompt(text) {
      document.getElementById('chatInput').value = text;
      sendChat();
    }

    function clearChat() {
      chatHistory = [];
      document.getElementById('chatLog').innerHTML =
        '<div class="msg joya"><div class="msg-meta">Joya &bull; Ready</div><div class="msg-body">Session cleared. Naya command bhejiye.</div></div>';
    }

    async function sendChat() {
      const inp = document.getElementById('chatInput');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      const log = document.getElementById('chatLog');
      log.innerHTML += '<div class="msg user"><div class="msg-meta">Ajay</div><div class="msg-body">' + esc(text) + '</div></div>';
      chatHistory.push({ role: 'user', content: text });
      log.scrollTop = log.scrollHeight;

      const btn = document.getElementById('chatBtn');
      btn.disabled = true;
      btn.textContent = 'Running...';
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ messages: chatHistory.slice(-10), userName: 'Ajay' })
        });
        const d = await res.json();
        const reply = d.reply || d.error || 'No response';
        chatHistory.push({ role: 'assistant', content: reply });
        log.innerHTML += '<div class="msg joya"><div class="msg-meta">Joya &bull; Memories: ' + (d.retrievedMemoriesCount ?? 0) + '</div><div class="msg-body">' + formatChatText(reply) + '</div></div>';
        log.scrollTop = log.scrollHeight;
      } catch (e) {
        log.innerHTML += '<div class="msg joya"><div class="msg-meta">Error</div><div class="msg-body">' + esc(e.message) + '</div></div>';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send';
      }
    }

    async function runSandbox() {
      const language = document.getElementById('sbLang').value;
      const code = document.getElementById('sbCode').value;
      const out = document.getElementById('sbOutput');
      const btn = document.getElementById('sbBtn');
      btn.disabled = true;
      btn.textContent = 'Running...';
      out.textContent = 'Executing in isolated riya_sandbox...';
      try {
        const res = await fetch('/api/sandbox/run', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ language, code, timeoutMs: 7000 })
        });
        const d = await res.json();
        out.textContent = JSON.stringify(d, null, 2);
      } catch (e) {
        out.textContent = 'Sandbox Error: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run Code';
      }
    }

    // ── VIEW 2: WORLD TELEMETRY (2D MAP + EMBEDDED 3D GLOBE) ──────────────────
    function project(lon, lat, w, h) {
      return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
    }

    function drawRadar(t) {
      const canvas = document.getElementById('radarCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.fillStyle = '#020a18';
      ctx.fillRect(0, 0, w, h);

      // Subtle Stark coordinate grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 150; lon += 30) {
        const [x] = project(lon, 0, w, h);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const [, y] = project(0, lat, w, h);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // Continents
      ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.1;
      for (const poly of CONTINENTS) {
        ctx.beginPath();
        poly.forEach(([lon, lat], i) => {
          const [x, y] = project(lon, lat, w, h);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Flights
      (t.flights?.sample || []).forEach(f => {
        const [x, y] = project(f.lon, f.lat, w, h);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      });

      // Weather Hubs
      (t.weather || []).forEach(hub => {
        const [x, y] = project(hub.lon, hub.lat, w, h);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.font = '11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
        ctx.fillStyle = '#d4d4d8';
        ctx.fillText(hub.city + ' ' + (hub.tempC ?? '-') + '°C', x + 7, y + 4);
      });

      // Earthquakes
      (t.quakes?.events || []).forEach(q => {
        const [x, y] = project(q.lon, q.lat, w, h);
        const r = Math.max(4, (q.mag || 3) * 1.7);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      });

      // ISS
      if (t.iss) {
        const [x, y] = project(t.iss.lon, t.iss.lat, w, h);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillStyle = '#bae6fd';
        ctx.fillText('ISS (' + t.iss.lat + '°, ' + t.iss.lon + '°)', x + 10, y - 8);
      }
    }

    function setWorldMode(mode) {
      worldMode = mode;
      document.getElementById('btnMode2d').classList.toggle('active', mode === '2d');
      document.getElementById('btnMode3d').classList.toggle('active', mode === '3d');
      document.getElementById('radarCanvas').style.display = mode === '2d' ? 'block' : 'none';
      document.getElementById('globeWrap').style.display = mode === '3d' ? 'block' : 'none';
      if (mode === '2d' && latestTelemetry) {
        drawRadar(latestTelemetry);
      } else if (mode === '3d') {
        initOrUpdateGlobe();
        resizeGlobe();
      }
    }

    function latLonToVec3(lat, lon, r) {
      const phi = (90 - lat) * (Math.PI / 180);
      const theta = (lon + 180) * (Math.PI / 180);
      return new THREE.Vector3(
        -r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
    }

    function initOrUpdateGlobe() {
      const host = document.getElementById('globeCanvas');
      const overlay = document.getElementById('globeOverlay');
      if (!host) return;
      if (typeof THREE === 'undefined') {
        overlay.textContent = 'Three.js failed to load from CDN. Use 2D Map or check network.';
        return;
      }

      if (!globeState) {
        const w = host.clientWidth || 720;
        const h = host.clientHeight || 430;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x09090b);
        const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 1000);
        camera.position.set(0, 4.5, 21);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const controls = typeof THREE.OrbitControls === 'function'
          ? new THREE.OrbitControls(camera, renderer.domElement)
          : null;
        if (controls) {
          controls.enableDamping = true;
          controls.dampingFactor = 0.06;
          controls.minDistance = 12;
          controls.maxDistance = 36;
        }

        const EARTH_R = 7.8;
        const earthGroup = new THREE.Group();
        const coreSphere = new THREE.Mesh(
          new THREE.SphereGeometry(EARTH_R - 0.04, 36, 36),
          new THREE.MeshBasicMaterial({ color: 0x111827 })
        );
        const wireSphere = new THREE.Mesh(
          new THREE.SphereGeometry(EARTH_R, 32, 24),
          new THREE.MeshBasicMaterial({ color: 0x3b82f6, wireframe: true, transparent: true, opacity: 0.28 })
        );
        earthGroup.add(coreSphere);
        earthGroup.add(wireSphere);
        scene.add(earthGroup);

        const orbitRing = new THREE.Mesh(
          new THREE.RingGeometry(9.5, 9.65, 72),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.25 })
        );
        orbitRing.rotation.x = Math.PI / 2.25;
        scene.add(orbitRing);

        const markersGroup = new THREE.Group();
        earthGroup.add(markersGroup);

        globeState = { scene, camera, renderer, controls, earthGroup, markersGroup, EARTH_R };

        (function animate() {
          requestAnimationFrame(animate);
          if (worldMode === '3d') {
            earthGroup.rotation.y += 0.0014;
            if (controls) controls.update();
            renderer.render(scene, camera);
          }
        })();
      }

      // Sync markers with latestTelemetry
      if (globeState && latestTelemetry) {
        const { markersGroup, EARTH_R } = globeState;
        while (markersGroup.children.length > 0) {
          markersGroup.remove(markersGroup.children[0]);
        }
        const addDot = (lat, lon, r, color, size) => {
          const m = new THREE.Mesh(
            new THREE.SphereGeometry(size, 10, 10),
            new THREE.MeshBasicMaterial({ color })
          );
          m.position.copy(latLonToVec3(lat, lon, r));
          markersGroup.add(m);
        };
        if (latestTelemetry.iss) {
          addDot(latestTelemetry.iss.lat, latestTelemetry.iss.lon, EARTH_R + 0.9, 0x38bdf8, 0.22);
          overlay.textContent = 'ISS ' + latestTelemetry.iss.lat + '°, ' + latestTelemetry.iss.lon + '° (' + latestTelemetry.iss.altitudeKm + ' km) · Drag to orbit';
        }
        (latestTelemetry.flights?.sample || []).forEach(f => addDot(f.lat, f.lon, EARTH_R + 0.14, 0xf59e0b, 0.075));
        (latestTelemetry.quakes?.events || []).forEach(q => addDot(q.lat, q.lon, EARTH_R + 0.1, 0xef4444, Math.min(0.22, 0.08 + (q.mag || 2) * 0.02)));
        (latestTelemetry.weather || []).forEach(w => addDot(w.lat, w.lon, EARTH_R + 0.08, 0x22c55e, 0.11));
      }
    }

    function resizeGlobe() {
      if (!globeState) return;
      const host = document.getElementById('globeCanvas');
      if (!host) return;
      const w = host.clientWidth || 720;
      const h = host.clientHeight || 430;
      globeState.camera.aspect = w / h;
      globeState.camera.updateProjectionMatrix();
      globeState.renderer.setSize(w, h);
    }

    window.addEventListener('resize', () => {
      if (worldMode === '3d') resizeGlobe();
    });

    async function refreshWorldTelemetry() {
      try {
        const res = await fetch('/api/world-telemetry');
        const t = await res.json();
        latestTelemetry = t;
        telemetryLoaded = true;
        document.getElementById('telUpdated').textContent = 'Updated ' + new Date(t.timestamp).toLocaleTimeString();

        if (t.iss) {
          document.getElementById('kpiIssCoords').textContent = t.iss.lat + '°, ' + t.iss.lon + '°';
          document.getElementById('kpiIssMeta').textContent = 'Alt ' + t.iss.altitudeKm + ' km · ' + t.iss.velocityKmh + ' km/h';
        } else {
          document.getElementById('kpiIssCoords').textContent = 'Unavailable';
        }

        document.getElementById('kpiFlights').textContent = t.flights?.totalActive ? t.flights.totalActive.toLocaleString() : 'Rate-limited';
        document.getElementById('kpiFlightsSub').textContent = (t.flights?.sample?.length || 0) + ' plotted · ' + (t.flights?.source || 'ADS-B');

        document.getElementById('kpiQuakes').textContent = String(t.quakes?.total24h ?? 0);
        const topQ = t.quakes?.events?.[0];
        document.getElementById('kpiQuakeTop').textContent = topQ ? ('M' + topQ.mag + ' · ' + topQ.place) : 'USGS 24h feed';

        document.getElementById('kpiMacro').textContent = t.macro ? (t.macro.value + (t.macro.unit ? ' ' + t.macro.unit : '%') + ' (' + t.macro.year + ')') : 'N/A';
        document.getElementById('kpiOntology').textContent = 'Graph: ' + (t.ontology?.nodes || 0) + ' nodes / ' + (t.ontology?.edges || 0) + ' edges';

        const lBadge = document.getElementById('local3dBadge');
        if (t.local3dViewer?.reachable) {
          lBadge.textContent = 'Local 4173: Online';
          lBadge.className = 'pill green';
        } else {
          lBadge.textContent = 'Embedded WebGL Ready';
          lBadge.className = 'pill';
        }

        const feedEl = document.getElementById('telemetryFeed');
        const items = [];
        if (t.iss) {
          items.push('<div class="feed-item"><div class="feed-title">ISS Orbital Telemetry</div><div class="feed-sub">Lat ' + t.iss.lat + ' / Lon ' + t.iss.lon + ' · ' + t.iss.altitudeKm + ' km · ' + esc(t.iss.visibility) + '</div></div>');
        }
        (t.quakes?.events || []).slice(0, 6).forEach(q => {
          items.push('<div class="feed-item"><div class="feed-title">Seismic M' + esc(q.mag) + ' — ' + esc(q.place) + '</div><div class="feed-sub">Depth ' + esc(q.depthKm) + ' km · ' + esc(q.time) + '</div></div>');
        });
        (t.flights?.sample || []).slice(0, 6).forEach(f => {
          items.push('<div class="feed-item"><div class="feed-title">Flight ' + esc(f.callsign) + ' (' + esc(f.country) + ')</div><div class="feed-sub">' + f.lat + ', ' + f.lon + ' · Alt ' + (f.altitudeM ?? '?') + 'm · Vel ' + (f.velocityMs ?? '?') + 'm/s</div></div>');
        });
        (t.weather || []).forEach(w => {
          items.push('<div class="feed-item"><div class="feed-title">Weather — ' + esc(w.city) + '</div><div class="feed-sub">Temp ' + esc(w.tempC) + '°C · Wind ' + esc(w.windKmh) + ' km/h</div></div>');
        });
        feedEl.innerHTML = items.join('');

        drawRadar(t);
        if (worldMode === '3d') initOrUpdateGlobe();
      } catch (e) {
        document.getElementById('telemetryFeed').textContent = 'Telemetry fetch failed: ' + e.message;
      }
    }

    // ── VIEW 3: OSINT & ENTITY GRAPH ──────────────────────────────────────────
    function runOsintPreset(target, type) {
      document.getElementById('osintTarget').value = target;
      document.getElementById('osintType').value = type;
      executeOsint();
    }

    async function executeOsint() {
      const target = document.getElementById('osintTarget').value.trim();
      const target_type = document.getElementById('osintType').value;
      if (!target) return;
      const btn = document.getElementById('osintBtn');
      const out = document.getElementById('osintOutput');
      const cards = document.getElementById('osintCards');
      btn.disabled = true;
      btn.textContent = 'Scanning...';
      out.textContent = 'Running public OSINT verification against "' + target + '"...';
      cards.innerHTML = '';
      try {
        const res = await fetch('/api/osint', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ target, target_type })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || ('HTTP ' + res.status));
        const intel = data.intel || data;
        const cardHtml = [];
        if (intel.type) {
          const subject = intel.domain || intel.username || intel.entity || intel.email || target;
          cardHtml.push('<div class="mini-card"><div class="mini-k">Classification</div><div class="mini-v">' + esc(intel.type.toUpperCase()) + '</div><div class="mini-s">' + esc(subject) + '</div></div>');
        }
        if (intel.type === 'company') {
          cardHtml.push('<div class="mini-card"><div class="mini-k">TLS / RDAP</div><div class="mini-v">' + esc(intel.tlsCert?.issuer || 'Verified HTTPS') + '</div><div class="mini-s">Reg: ' + esc(intel.rdapInfo?.registered || 'N/A') + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">Hosting / ASN</div><div class="mini-v">' + esc(intel.ipIntel?.org || (intel.aRecords || [])[0] || 'DNS Active') + '</div><div class="mini-s">' + esc(intel.ipIntel?.asn || '') + ' · CDN: ' + esc(intel.cdn) + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">Subdomains (crt.sh)</div><div class="mini-v">' + esc(intel.subdomainsCount ?? (intel.subdomains || []).length) + ' Found</div><div class="mini-s">SPF: ' + (intel.spfRecord ? 'Yes' : 'No') + ' · DMARC: ' + (intel.dmarcRecord ? 'Yes' : 'No') + '</div></div>');
        }
        if (intel.type === 'developer') {
          cardHtml.push('<div class="mini-card"><div class="mini-k">GitHub Identity</div><div class="mini-v">' + esc(intel.name || intel.username) + '</div><div class="mini-s">' + esc(intel.location || 'Public') + ' · ' + esc(intel.accountAgeYears || '') + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">Repositories</div><div class="mini-v">' + esc(intel.publicRepos) + ' Public</div><div class="mini-s">Followers: ' + esc(intel.followers) + ' · Accounts: ' + esc((intel.publicAccounts || []).length) + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">Primary Stack</div><div class="mini-v">' + esc((intel.primaryLanguages || [])[0] || 'Multi-Lang') + '</div><div class="mini-s">' + esc((intel.primaryLanguages || []).join(', ')) + '</div></div>');
        }
        if (intel.type === 'email') {
          cardHtml.push('<div class="mini-card"><div class="mini-k">Mail Infrastructure</div><div class="mini-v">' + esc(intel.mailProvider || 'Custom') + '</div><div class="mini-s">SPF: ' + (intel.spfRecord ? 'Yes' : 'No') + ' · DMARC: ' + (intel.dmarcRecord ? 'Yes' : 'No') + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">Matched Public Profiles</div><div class="mini-v">' + esc((intel.publicAccounts || []).length + (intel.gravatarProfile ? 1 : 0)) + ' Found</div><div class="mini-s">Commits: ' + esc((intel.publicCommits || []).length) + ' · GitHub: ' + (intel.githubUser ? esc(intel.githubUser.login) : 'None') + '</div></div>');
        }
        if (intel.type === 'entity') {
          cardHtml.push('<div class="mini-card"><div class="mini-k">Wikipedia / Wikidata</div><div class="mini-v">' + esc(intel.entity) + '</div><div class="mini-s">' + esc(intel.description || '') + '</div></div>');
          cardHtml.push('<div class="mini-card"><div class="mini-k">News Headlines</div><div class="mini-v">' + esc((intel.recentHeadlines || []).length) + ' Found</div><div class="mini-s">' + esc((intel.recentHeadlines?.[0]?.title || '').slice(0, 75)) + '</div></div>');
        }
        cards.innerHTML = cardHtml.join('');

        // Structured readable dossier (subdomains, SaaS, accounts, commits, Wayback, robots/security)
        const dBlocks = [];
        if (intel.subdomains?.length) {
          dBlocks.push('<div class="mini-card" style="margin-bottom:8px;"><div class="mini-k">Discovered Subdomains (Certificate Transparency)</div><div class="chat-prompts" style="margin-top:6px;">' +
            intel.subdomains.slice(0, 18).map(s => '<span class="pill">' + esc(s) + '</span>').join('') +
            '</div></div>');
        }
        if (intel.saasDetected?.length || intel.securityTxtContact || intel.waybackSnapshot) {
          dBlocks.push('<div class="mini-card" style="margin-bottom:8px;"><div class="mini-k">Infrastructure Intelligence &amp; SaaS Stack</div><div style="font-size:12.5px; color:var(--text-secondary); line-height:1.6;">' +
            (intel.saasDetected?.length ? '<strong>Verified SaaS (DNS TXT):</strong> ' + esc(intel.saasDetected.join(', ')) + '<br>' : '') +
            (intel.securityTxtContact ? '<strong>security.txt Contact:</strong> ' + esc(intel.securityTxtContact) + '<br>' : '') +
            (intel.robotsDisallowed?.length ? '<strong>robots.txt Disallowed Paths:</strong> <code>' + esc(intel.robotsDisallowed.slice(0, 6).join(', ')) + '</code><br>' : '') +
            (intel.waybackSnapshot ? '<strong>Archive Snapshot:</strong> <a href="' + esc(intel.waybackSnapshot.url) + '" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;">Wayback Machine (' + esc(intel.waybackSnapshot.timestamp.slice(0, 8)) + ') &nearr;</a>' : '') +
            '</div></div>');
        }
        if (intel.publicAccounts?.length) {
          dBlocks.push('<div class="mini-card" style="margin-bottom:8px;"><div class="mini-k">Verified Public Accounts (' + esc(intel.usernamePart || intel.username) + ')</div><div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">' +
            intel.publicAccounts.map(a =>
              '<div style="font-size:12.5px;"><a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" style="color:#60a5fa; font-weight:500;">' + esc(a.platform) + ' (@' + esc(a.handle) + ') &nearr;</a> <span style="color:var(--text-muted);">— ' + esc(a.details) + '</span></div>'
            ).join('') +
            '</div></div>');
        }
        if (intel.publicCommits?.length) {
          dBlocks.push('<div class="mini-card" style="margin-bottom:8px;"><div class="mini-k">Public GitHub Commit Author Traces</div>' +
            intel.publicCommits.map(c =>
              '<div style="font-size:12px;"><a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;">' + esc(c.repo) + '</a> — ' + esc(c.authorName) + ' (' + esc(c.date) + ')</div>'
            ).join('') +
            '</div>');
        }
        if (intel.breachCheckUrl) {
          dBlocks.push('<div style="font-size:12px; color:var(--text-muted); margin-bottom:6px;">Check public breach exposure directly: <a href="' + esc(intel.breachCheckUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;">Have I Been Pwned &nearr;</a></div>');
        }
        const dosEl = document.getElementById('osintDossier');
        if (dosEl) dosEl.innerHTML = dBlocks.join('') || '<div style="font-size:12.5px; color:var(--text-muted);">Summary loaded — expand Raw JSON below for full records.</div>';

        out.textContent = JSON.stringify(intel, null, 2);
        loadOntologyGraph(false);
        loadAuditAndApprovals();
      } catch (e) {
        out.textContent = 'OSINT Error: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run Recon';
      }
    }

    async function loadOntologyGraph(useQuery = false) {
      const container = document.getElementById('ontologyNetwork');
      const badge = document.getElementById('graphStatsBadge');
      const q = useQuery ? document.getElementById('graphQueryInput').value.trim() : '';
      try {
        const url = q ? ('/api/ontology?q=' + encodeURIComponent(q)) : '/api/ontology';
        const res = await fetch(url);
        const raw = await res.json();
        graphLoaded = true;

        const rawNodes = raw.nodes || (raw.entities || []).map(e => ({ id: e.name, label: e.name, group: e.type, properties: e.properties }));
        const rawEdges = raw.edges || (raw.links || []).map(l => ({ from: l.source, to: l.target, label: l.relation }));

        badge.textContent = rawNodes.length + ' nodes · ' + rawEdges.length + ' edges';

        if (typeof vis === 'undefined') {
          container.innerHTML = '<div style="padding:20px;color:var(--text-muted);font-size:12.5px;">Vis-Network library unavailable offline. Nodes loaded: ' + rawNodes.length + '</div>';
          return;
        }

        const groupColors = {
          AI_AGENT: { background: '#1e3a8a', border: '#3b82f6' },
          ARCHITECT: { background: '#1e293b', border: '#38bdf8' },
          DATABASE: { background: '#14532d', border: '#22c55e' },
          INFRASTRUCTURE: { background: '#27272a', border: '#71717a' },
          SURVEILLANCE: { background: '#312e81', border: '#6366f1' },
          COMPANY: { background: '#3b0764', border: '#a855f7' },
          DEVELOPER: { background: '#0c4a6e', border: '#0ea5e9' }
        };

        const nodes = new vis.DataSet(rawNodes.map(n => {
          const c = groupColors[n.group] || { background: '#18181b', border: '#3f3f46' };
          return {
            id: n.id,
            label: n.label,
            group: n.group,
            properties: n.properties || {},
            shape: 'box',
            color: {
              background: c.background,
              border: c.border,
              highlight: { background: '#1d4ed8', border: '#93c5fd' }
            },
            font: { color: '#fafafa', face: 'Inter, system-ui, sans-serif', size: 12 },
            margin: 9
          };
        }));

        const edges = new vis.DataSet(rawEdges.map(e => ({
          from: e.from,
          to: e.to,
          label: e.label,
          arrows: 'to',
          color: { color: '#3f3f46', highlight: '#3b82f6' },
          font: { color: '#71717a', size: 10, align: 'top', strokeWidth: 0 }
        })));

        const options = {
          interaction: { hover: true, navigationButtons: false },
          physics: { barnesHut: { gravitationalConstant: -2800, centralGravity: 0.3, springLength: 165 } }
        };

        ontologyNetwork = new vis.Network(container, { nodes, edges }, options);
        ontologyNetwork.on('click', params => {
          const infoEl = document.getElementById('graphSelectedNode');
          if (params.nodes && params.nodes.length) {
            const node = nodes.get(params.nodes[0]);
            const props = Object.entries(node.properties || {}).map(([k, v]) => k + ': ' + v).join(' · ');
            infoEl.innerHTML = '<strong>' + esc(node.label) + '</strong> (' + esc(node.group || 'ENTITY') + ')' + (props ? ' — ' + esc(props) : '');
          }
        });
      } catch (e) {
        badge.textContent = 'Graph error';
        document.getElementById('graphSelectedNode').textContent = 'Failed to load graph: ' + e.message;
      }
    }

    function resetOntologyGraph() {
      document.getElementById('graphQueryInput').value = '';
      loadOntologyGraph(false);
    }

    function fitOntologyGraph() {
      if (ontologyNetwork) ontologyNetwork.fit({ animation: true });
    }

    // ── VIEW 4: DOCS / SHEETS / PDF + /api/proof-pdf ──────────────────────────
    function toggleDocFields() {
      const fmt = document.getElementById('docFormat').value;
      document.getElementById('docStyle').style.display = fmt === 'pdf' ? 'inline-block' : 'none';
    }

    async function compileDocument() {
      const format = document.getElementById('docFormat').value;
      const style = document.getElementById('docStyle').value;
      const title = document.getElementById('docTitle').value.trim() || 'Joya Intelligence Briefing';
      const content = document.getElementById('docBody').value;
      const status = document.getElementById('docStatus');
      const btn = document.getElementById('docBtn');
      btn.disabled = true;
      btn.textContent = 'Compiling...';
      status.textContent = 'Compiling ' + format.toUpperCase() + '...';
      try {
        const res = await fetch('/api/doc-compile', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ format, style, title, content })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || err.error || ('HTTP ' + res.status));
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = title.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.' + format;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        status.textContent = 'Compiled & downloaded ' + format.toUpperCase() + ' (' + blob.size.toLocaleString() + ' bytes).';
      } catch (e) {
        status.textContent = 'Compile Error: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Compile & Download';
      }
    }

    function updateProofPdfBadge(ready) {
      const el = document.getElementById('proofPdfStatus');
      if (!el) return;
      if (ready) {
        el.textContent = 'Ready';
        el.className = 'pill green';
      } else {
        el.textContent = 'Compiling';
        el.className = 'pill amber';
      }
    }

    async function checkProofPdfStatus() {
      try {
        const res = await fetch('/api/console/status');
        const d = await res.json();
        updateProofPdfBadge(Boolean(d.proofPdfReady));
      } catch (_) {}
    }

    async function downloadProofPdf() {
      const btn = document.getElementById('proofPdfBtn');
      const msg = document.getElementById('proofPdfMsg');
      btn.disabled = true;
      btn.textContent = 'Fetching PDF...';
      msg.textContent = '';
      try {
        const res = await fetch('/api/proof-pdf');
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || ('HTTP ' + res.status));
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'joya_verified_capabilities.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        updateProofPdfBadge(true);
        msg.style.color = '#86efac';
        msg.textContent = 'Downloaded joya_verified_capabilities.pdf (' + blob.size.toLocaleString() + ' bytes).';
      } catch (e) {
        msg.style.color = '#fde047';
        msg.textContent = e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Download Verified Capabilities PDF';
      }
    }

    // ── VIEW 5: RULES, PROVIDERS & 11 GOD'S EYE KEYS ──────────────────────────
    async function loadRules() {
      const box = document.getElementById('rulesList');
      try {
        const res = await fetch('/api/rules');
        const d = await res.json();
        if (!d.rules || !d.rules.length) {
          box.innerHTML = '<div class="feed-item">No custom rules configured yet.</div>';
          return;
        }
        box.innerHTML = d.rules.map((r, i) =>
          '<div class="feed-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div><div class="feed-title">Rule #' + (i + 1) + '</div><div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">' + esc(r.content || r.rule) + '</div></div>' +
          (r.removable !== false
            ? '<button class="btn danger" onclick="deleteRule(\\'' + esc(r.id) + '\\')">Delete</button>'
            : '<span class="pill">Core</span>') +
          '</div>'
        ).join('');
      } catch (e) {
        box.textContent = 'Rules load error: ' + e.message;
      }
    }

    async function addRule() {
      const inp = document.getElementById('newRuleInput');
      const rule = inp.value.trim();
      if (!rule) return;
      const res = await fetch('/api/rules', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ rule })
      });
      if (res.ok) {
        inp.value = '';
        loadRules();
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.message || 'Failed to add rule (verify RIYA_API_KEY).');
      }
    }

    async function deleteRule(id) {
      const res = await fetch('/api/rules/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: authHeaders()
      });
      if (res.ok) loadRules();
    }

    async function loadMemories() {
      try {
        const res = await fetch('/api/memories');
        const d = await res.json();
        if (d.notice && (!d.memories || !d.memories.length)) {
          document.getElementById('memBox').textContent = d.notice;
          return;
        }
        document.getElementById('memBox').textContent = JSON.stringify((d.memories || []).slice(0, 8), null, 2);
      } catch (e) {
        document.getElementById('memBox').textContent = 'Memories unavailable: ' + e.message;
      }
    }

    async function loadProviderStatus() {
      const listEl = document.getElementById('serverProvidersList');
      try {
        const [mRes, sRes] = await Promise.all([fetch('/api/models'), fetch('/api/console/status')]);
        const m = await mRes.json();
        const s = await sRes.json();
        const rows = [
          ['Google Gemini (GEMINI_API_KEY)', m.providers?.gemini?.configured ? 'Configured (' + m.providers.gemini.primaryModel + ')' : 'Not Set', m.providers?.gemini?.configured],
          ['Groq Cloud (GROQ_API_KEY)', m.providers?.groq?.configured ? 'Configured' : 'Standby', m.providers?.groq?.configured],
          ['OpenRouter (OPENROUTER_API_KEY)', m.providers?.openrouter?.configured ? 'Configured' : 'Standby', m.providers?.openrouter?.configured],
          ['Local LLM (LOCAL_LLM_URL)', m.providers?.localLlm?.configured ? 'Configured' : 'Standby', m.providers?.localLlm?.configured],
          ['Vector Memory (DATABASE_URL)', s.dbConfigured ? 'Connected (Neon pgvector)' : 'Not Configured', s.dbConfigured],
          ['Telegram Bot (TELEGRAM_BOT_TOKEN)', s.telegramConfigured ? 'Active' : 'Disabled', s.telegramConfigured]
        ];
        listEl.innerHTML = rows.map(([label, val, ok]) =>
          '<div class="kv-row"><span class="kv-key">' + esc(label) + '</span><span class="kv-val" style="color:' + (ok ? '#86efac' : 'var(--text-muted)') + ';">' + esc(val) + '</span></div>'
        ).join('');
      } catch (e) {
        listEl.innerHTML = '<div class="kv-row"><span class="kv-key">Failed to load providers: ' + esc(e.message) + '</span></div>';
      }
    }

    function renderGodsEyeKeysTable() {
      const tbody = document.getElementById('godsEyeKeysBody');
      if (!tbody) return;
      tbody.innerHTML = GODS_EYE_KEYS.map((k, idx) =>
        '<tr>' +
          '<td>' + (idx + 1) + '</td>' +
          '<td style="color:var(--text);font-weight:500;">' + esc(k.name) + '</td>' +
          '<td><code>' + esc(k.envVar) + '</code></td>' +
          '<td><span class="pill ' + esc(k.tierTone) + '" style="padding:2px 8px;font-size:11px;">' + esc(k.tier) + '</span></td>' +
          '<td>' + esc(k.purpose) + '</td>' +
          '<td><a href="' + esc(k.url) + '" target="_blank" rel="noopener noreferrer">Get Key &nearr;</a></td>' +
        '</tr>'
      ).join('');
    }

    // ── VIEW 0: DEEP PUBLIC INTERNET RESEARCH & PDF READER ────────────────────
    function runResearchPreset(q) {
      document.getElementById('researchQuery').value = q;
      executeDeepResearch();
    }

    async function executeDeepResearch() {
      const query = document.getElementById('researchQuery').value.trim();
      if (!query) return;
      const btn = document.getElementById('researchBtn');
      const box = document.getElementById('researchResults');
      const exp = document.getElementById('researchExportActions');
      btn.disabled = true;
      btn.textContent = 'Researching...';
      exp.style.display = 'none';
      box.innerHTML = '<div style="font-size:13px; color:var(--text-secondary);">Querying Wikipedia, Wikidata, Bing News, DuckDuckGo, and extracting live web pages for <strong>' + esc(query) + '</strong>...</div>';

      try {
        const res = await fetch('/api/research', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ query })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || ('HTTP ' + res.status));
        const d = data.dossier || data;
        latestDossier = d;
        exp.style.display = 'flex';

        let html = '<div class="dossier-hero">';
        if (d.imageUrl) {
          html += '<img class="dossier-photo" referrerpolicy="no-referrer" onerror="this.style.display=\\'none\\'" src="' + esc(d.imageUrl) + '" alt="' + esc(d.canonicalTitle) + '" />';
        }
        html += '<div style="flex:1; min-width:240px;">' +
          '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">' +
            '<h3 style="font-size:17px; font-weight:600; color:var(--text);">' + esc(d.canonicalTitle) + '</h3>' +
            '<span class="pill blue">' + esc(d.description || 'Verified Topic') + '</span>' +
            (d.wikipediaUrl ? '<a class="pill clickable" style="text-decoration:none;" href="' + esc(d.wikipediaUrl) + '" target="_blank" rel="noopener noreferrer">Wikipedia &nearr;</a>' : '') +
          '</div>' +
          '<p style="font-size:13px; color:var(--text-secondary); line-height:1.55; margin-bottom:6px;">' + esc(d.summary || 'No summary extract returned.') + '</p>' +
          '<div style="font-size:11.5px; color:#86efac;">' + esc(d.verificationNote || '') + '</div>' +
        '</div></div>';

        if (d.sections && d.sections.length > 1) {
          html += '<div class="section-grid">';
          d.sections.slice(1, 5).forEach(sec => {
            html += '<div class="mini-card"><div class="mini-k">' + esc(sec.heading) + '</div><div style="font-size:12.5px; color:var(--text-secondary); line-height:1.5; max-height:155px; overflow-y:auto;">' + esc(sec.content) + '</div></div>';
          });
          html += '</div>';
        }

        if (d.extractedSources && d.extractedSources.length) {
          html += '<div style="margin-bottom:12px;"><div class="card-title" style="font-size:13px; margin-bottom:8px;">Extracted Live Article Evidence</div><div class="section-grid">';
          d.extractedSources.forEach(s => {
            html += '<div class="doc-quote"><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' &nearr;</a>' +
              (s.published ? '<div style="font-size:11px; color:var(--text-muted); margin:2px 0 6px;">' + esc(s.published) + '</div>' : '<div style="margin-bottom:4px;"></div>') +
              '<div>' + esc(s.passage) + '</div></div>';
          });
          html += '</div></div>';
        }

        if ((d.headlines && d.headlines.length) || (d.hackerNews && d.hackerNews.length)) {
          html += '<div class="section-grid" style="margin-bottom:10px;">';
          if (d.headlines?.length) {
            html += '<div class="mini-card"><div class="mini-k">Recent News &amp; Links (' + d.headlines.length + ')</div>' +
              d.headlines.slice(0, 5).map(h =>
                '<div style="font-size:12px; margin-bottom:6px;">&bull; <a href="' + esc(h.url || '#') + '" target="_blank" rel="noopener noreferrer" style="color:#60a5fa; text-decoration:none;">' + esc(h.title) + '</a>' +
                (h.published ? ' <span style="color:var(--text-muted);">(' + esc(h.published.slice(0, 16)) + ')</span>' : '') + '</div>'
              ).join('') + '</div>';
          }
          if (d.technicalIntel) {
            const ti = d.technicalIntel;
            html += '<div class="mini-card"><div class="mini-k">Technical Infrastructure (' + esc(ti.domain || ti.email || ti.username || '') + ')</div>' +
              '<div style="font-size:12px; color:var(--text-secondary);">' +
                (ti.cdn ? 'CDN: ' + esc(ti.cdn) + ' · ' : '') +
                (ti.mailProvider ? 'Mail: ' + esc(ti.mailProvider) + ' · ' : '') +
                (ti.tlsCert?.issuer ? 'TLS: ' + esc(ti.tlsCert.issuer) : '') +
              '</div></div>';
          }
          html += '</div>';
        }

        html += '<details style="font-size:12px; color:var(--text-muted);"><summary style="cursor:pointer; color:var(--text-secondary);">View Raw Research Dossier JSON (' + (d.allSources?.length || 0) + ' sources)</summary><pre class="out-box" style="margin-top:8px; max-height:240px;">' + esc(JSON.stringify(d, null, 2)) + '</pre></details>';
        box.innerHTML = html;
        loadOntologyGraph(false);
        loadAuditAndApprovals();
      } catch (e) {
        box.innerHTML = '<div style="font-size:13px; color:#fca5a5;">Research Error: ' + esc(e.message) + '</div>';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Research Everything';
      }
    }

    function exportResearchDossier(fmt) {
      if (!latestDossier) return;
      const d = latestDossier;
      const lines = [
        '# ' + d.canonicalTitle,
        d.description || '',
        '',
        '## Overview',
        d.summary || '',
        '',
        ...(d.sections || []).slice(1, 5).flatMap(s => ['## ' + s.heading, s.content, '']),
        '## Verified Sources',
        ...(d.allSources || []).map(s => '- ' + s.title + ': ' + s.url)
      ].join('\\n');
      document.getElementById('docFormat').value = fmt;
      toggleDocFields();
      document.getElementById('docTitle').value = 'Research Dossier - ' + d.canonicalTitle;
      document.getElementById('docBody').value = lines;
      compileDocument();
    }

    function setToolTab(tab) {
      const isSb = tab === 'sandbox';
      document.getElementById('paneSandbox').style.display = isSb ? 'flex' : 'none';
      document.getElementById('panePdfReader').style.display = isSb ? 'none' : 'flex';
      document.getElementById('btnToolSandbox').classList.toggle('active', isSb);
      document.getElementById('btnToolPdf').classList.toggle('active', !isSb);
      document.getElementById('sbLang').style.display = isSb ? 'inline-block' : 'none';
      document.getElementById('toolPaneTitle').textContent = isSb ? 'Code Sandbox' : 'PDF Reader & Q&A';
      document.getElementById('toolPaneSub').textContent = isSb ? 'Executes inside isolated riya_sandbox directory (secrets stripped)' : 'Extracts page-by-page PDF text and answers grounded questions';
    }

    async function readUploadedPdf() {
      const fileInp = document.getElementById('pdfFileInput');
      const qInp = document.getElementById('pdfQuestionInput');
      const out = document.getElementById('pdfReadOutput');
      const btn = document.getElementById('pdfReadBtn');
      const file = fileInp.files?.[0];
      if (!file) { out.textContent = 'Please select a .pdf file first.'; return; }

      btn.disabled = true;
      btn.textContent = 'Reading...';
      out.textContent = 'Extracting text from ' + file.name + '...';
      try {
        const base64Pdf = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read local file'));
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/pdf-read', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ base64Pdf, filename: file.name, question: qInp.value.trim() })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || ('HTTP ' + res.status));
        let text = 'FILE: ' + data.filename + ' | PAGES: ' + data.totalPages + ' | CHARS: ' + data.charCount + '\\n\\n';
        if (data.answer) text += 'GROUNDED Q&A ANSWER:\\n' + data.answer + '\\n\\n--- EXTRACTED PAGES ---\\n\\n';
        text += (data.pages || []).map(p => '[Page ' + p.pageNumber + ']\\n' + p.text).join('\\n\\n');
        out.textContent = text;
        loadAuditAndApprovals();
      } catch (e) {
        out.textContent = 'PDF Read Error: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Read PDF';
      }
    }

    async function loadAuditAndApprovals() {
      const aprBox = document.getElementById('approvalsList');
      const audBox = document.getElementById('auditLogList');
      try {
        const [aprRes, audRes] = await Promise.all([fetch('/api/approvals'), fetch('/api/audit')]);
        const aprData = await aprRes.json();
        const audData = await audRes.json();

        if (!aprData.approvals?.length) {
          aprBox.innerHTML = '<div style="font-size:12.5px; color:var(--text-muted);">No high-impact actions queued. Use "Queue Check" to test approval gating.</div>';
        } else {
          aprBox.innerHTML = aprData.approvals.map(a =>
            '<div class="feed-item"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
              '<div><div class="feed-title">' + esc(a.action) + ' · ' + esc(a.target) + '</div><div class="feed-meta">' + esc(a.reason) + ' (' + esc(a.status.toUpperCase()) + ')</div></div>' +
              (a.status === 'pending'
                ? '<div class="row"><button class="btn" style="padding:4px 8px;font-size:11px;" onclick="decideApproval(\\'' + esc(a.id) + '\\', \\'approve\\')">Approve</button><button class="btn danger" onclick="decideApproval(\\'' + esc(a.id) + '\\', \\'reject\\')">Reject</button></div>'
                : '<span class="pill ' + (a.status === 'approved' ? 'green' : 'amber') + '">' + esc(a.status) + '</span>') +
            '</div></div>'
          ).join('');
        }

        if (!audData.entries?.length) {
          audBox.innerHTML = '<div style="font-size:12.5px; color:var(--text-muted);">No tool executions recorded in this session yet.</div>';
        } else {
          audBox.innerHTML = audData.entries.map(e =>
            '<div class="feed-item"><div class="feed-title">' + esc(e.action) + ' → ' + esc(e.target) + '</div><div class="feed-meta">' + esc(e.status.toUpperCase()) + ' · ' + esc(e.summary) + '</div></div>'
          ).join('');
        }
      } catch (e) {
        if (audBox) audBox.textContent = 'Audit load failed: ' + e.message;
      }
    }

    async function requestSampleApproval() {
      await fetch('/api/approvals', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action: 'github_commit_file', target: 'Ajaykumar106/Riya', reason: 'Verify human approval gate before repository modification.' })
      });
      loadAuditAndApprovals();
    }

    async function decideApproval(id, decision) {
      await fetch('/api/approvals/' + encodeURIComponent(id) + '/decide', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ decision })
      });
      loadAuditAndApprovals();
    }

    (async () => {
      renderGodsEyeKeysTable();
      const ok = await checkAuthStatus();
      if (ok) {
        await Promise.allSettled([
          refreshWorldTelemetry(),
          loadOntologyGraph(false),
          checkProofPdfStatus(),
          loadRules(),
          loadMemories(),
          loadProviderStatus(),
          loadAuditAndApprovals()
        ]);
      }
    })();
  </script>
</body>
</html>`;
}

module.exports = {
  fetchWorldTelemetry,
  renderConsoleHtml,
  GODS_EYE_API_KEYS
};
