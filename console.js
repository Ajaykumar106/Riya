/**
 * Joya Tactical Intelligence Console & Live World Telemetry Engine
 * Serves verified real-time geospatial feeds (ISS, OpenSky ADS-B, USGS Seismic,
 * Open-Meteo Weather, World Bank Macro) and the standalone /console UI.
 */

const WORLD_HUBS = [
  { name: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  { name: 'Mumbai', lat: 19.0760, lon: 72.8777 },
  { name: 'London', lat: 51.5074, lon: -0.1278 },
  { name: 'Washington', lat: 38.9072, lon: -77.0369 }
];

// Simple generalized continental outlines [lon, lat] polygons for crisp Canvas radar rendering
const CONTINENT_POLYGONS = [
  [[-168,65],[-140,70],[-95,72],[-65,65],[-53,47],[-67,44],[-81,25],[-97,26],[-105,20],[-84,9],[-79,8],[-88,16],[-105,20],[-117,32],[-125,49],[-140,60],[-168,65]], // N America
  [[-80,10],[-70,12],[-50,1],[-35,-6],[-39,-22],[-53,-33],[-68,-54],[-74,-46],[-71,-18],[-81,-4],[-80,10]], // S America
  [[-10,36],[0,38],[5,44],[2,51],[10,55],[18,55],[28,60],[30,70],[14,68],[5,60],[-5,50],[-9,43],[-10,36]], // Europe
  [[-17,15],[-6,36],[11,37],[32,31],[43,12],[51,12],[40,-5],[33,-26],[18,-34],[12,-16],[9,4],[-8,5],[-17,15]], // Africa
  [[27,41],[42,42],[55,25],[68,23],[77,8],[80,13],[89,22],[98,16],[104,2],[109,12],[122,31],[129,35],[141,45],[160,60],[178,66],[130,72],[70,73],[42,67],[30,60],[27,41]], // Asia
  [[114,-22],[130,-12],[142,-11],[153,-28],[147,-38],[136,-35],[115,-34],[114,-22]] // Australia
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

  // 2. Cloud-resilient fallback A: adsb.lol global (/v2/ladd + major 250nm hubs)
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

function renderConsoleHtml({ selfUrl = '', toolsCount = 28 } = {}) {
  const polygonsJson = JSON.stringify(CONTINENT_POLYGONS);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JOYA // Tactical Intelligence Console</title>
  <style>
    :root {
      --bg: #04070e;
      --panel: #0a101d;
      --panel-2: #0f172a;
      --border: #1e293b;
      --border-hi: #334155;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --cyan: #22d3ee;
      --emerald: #10b981;
      --amber: #f59e0b;
      --rose: #f43f5e;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: var(--bg); color: var(--text); font-family: var(--sans); min-height: 100vh; display: flex; flex-direction: column; }
    header {
      background: rgba(10, 16, 29, 0.95);
      border-bottom: 1px solid var(--border);
      padding: 12px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      position: sticky;
      top: 0;
      z-index: 30;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .pulse-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--emerald); box-shadow: 0 0 12px var(--emerald); }
    .brand-title { font-family: var(--mono); font-size: 15px; font-weight: 700; letter-spacing: 1.5px; color: #f8fafc; }
    .brand-sub { font-family: var(--mono); font-size: 11px; color: var(--cyan); }
    .nav-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .chip {
      font-family: var(--mono);
      font-size: 11px;
      padding: 6px 10px;
      border-radius: 6px;
      background: var(--panel-2);
      border: 1px solid var(--border);
      color: var(--muted);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    .chip:hover { border-color: var(--cyan); color: #fff; }
    .chip.ok { color: var(--emerald); border-color: rgba(16, 185, 129, 0.35); }
    .chip.lock { color: var(--amber); border-color: rgba(245, 158, 11, 0.35); }

    .tabs {
      display: flex;
      gap: 4px;
      padding: 10px 20px 0;
      border-bottom: 1px solid var(--border);
      background: var(--panel);
      overflow-x: auto;
    }
    .tab-btn {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--muted);
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 600;
      padding: 10px 14px;
      cursor: pointer;
      white-space: nowrap;
      transition: color 0.15s, border-color 0.15s;
    }
    .tab-btn:hover { color: #fff; }
    .tab-btn.active { color: var(--cyan); border-bottom-color: var(--cyan); background: rgba(34, 211, 238, 0.06); }

    main { flex: 1; padding: 18px 20px; max-width: 1460px; width: 100%; margin: 0 auto; }
    .tab-pane { display: none; }
    .tab-pane.active { display: block; }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .card-label { font-family: var(--mono); font-size: 10px; letter-spacing: 1px; color: var(--muted); text-transform: uppercase; }
    .card-val { font-family: var(--mono); font-size: 20px; font-weight: 700; color: #f8fafc; margin-top: 6px; }
    .card-sub { font-size: 12px; color: var(--cyan); margin-top: 4px; font-family: var(--mono); }

    .split-2 { display: grid; grid-template-columns: 1.55fr 1fr; gap: 14px; }
    .split-eq { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    @media (max-width: 980px) { .split-2, .split-eq { grid-template-columns: 1fr; } }

    .section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px; flex-wrap: wrap; }
    .section-title { font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: 1px; color: var(--cyan); text-transform: uppercase; }
    .map-wrap { position: relative; background: #02050b; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    canvas#radarCanvas { width: 100%; height: 370px; display: block; }
    .legend { display: flex; gap: 14px; flex-wrap: wrap; font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 8px; }
    .dot-iss { color: #22d3ee; } .dot-flt { color: #f59e0b; } .dot-eq { color: #f43f5e; } .dot-hub { color: #10b981; }

    .feed-list { max-height: 370px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .feed-item { background: var(--panel-2); border: 1px solid var(--border); border-radius: 7px; padding: 9px 11px; font-size: 12px; }
    .feed-item strong { color: #f8fafc; font-family: var(--mono); }
    .feed-meta { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 3px; }

    .form-row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    input, select, textarea {
      background: #060b14;
      border: 1px solid var(--border-hi);
      color: #f8fafc;
      border-radius: 7px;
      padding: 9px 12px;
      font-family: var(--mono);
      font-size: 12px;
      outline: none;
    }
    input:focus, select:focus, textarea:focus { border-color: var(--cyan); }
    .grow { flex: 1; min-width: 220px; }
    .btn {
      background: var(--cyan);
      color: #03111c;
      border: none;
      border-radius: 7px;
      padding: 9px 15px;
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn:hover { filter: brightness(1.1); }
    .btn.secondary { background: var(--panel-2); color: var(--text); border: 1px solid var(--border-hi); }
    .btn.danger { background: rgba(244, 63, 94, 0.15); color: #fda4af; border: 1px solid rgba(244, 63, 94, 0.35); padding: 5px 9px; font-size: 11px; }
    .btn:disabled { opacity: 0.5; cursor: wait; }

    .presets { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    .preset-pill { background: var(--panel-2); border: 1px solid var(--border); color: var(--cyan); font-family: var(--mono); font-size: 11px; padding: 5px 10px; border-radius: 999px; cursor: pointer; }
    .preset-pill:hover { border-color: var(--cyan); }

    pre.out-box {
      background: #02050b;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 13px;
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.55;
      color: #cbd5e1;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 440px;
      overflow-y: auto;
    }
    .intel-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .chat-log { height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding: 10px; background: #02050b; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 10px; }
    .msg { padding: 9px 12px; border-radius: 8px; font-size: 13px; line-height: 1.5; max-width: 92%; white-space: pre-wrap; }
    .msg.user { align-self: flex-end; background: #16243d; border: 1px solid #2b4570; color: #f8fafc; }
    .msg.joya { align-self: flex-start; background: #0b1424; border: 1px solid var(--border); color: #e2e8f0; }
    .msg-meta { font-family: var(--mono); font-size: 10px; color: var(--cyan); margin-bottom: 4px; }

    #authOverlay {
      position: fixed; inset: 0; background: rgba(4, 7, 14, 0.94); z-index: 99;
      display: none; align-items: center; justify-content: center; padding: 20px;
    }
    .auth-box { max-width: 420px; width: 100%; background: var(--panel); border: 1px solid var(--border-hi); border-radius: 12px; padding: 22px; }
    .sec-badge { display: flex; justify-content: space-between; padding: 8px 10px; border-bottom: 1px solid var(--border); font-family: var(--mono); font-size: 12px; }
    .sec-badge:last-child { border-bottom: none; }
  </style>
</head>
<body>
  <div id="authOverlay">
    <div class="auth-box">
      <div class="section-title" style="margin-bottom:8px;">OPERATOR AUTHENTICATION REQUIRED</div>
      <p style="font-size:13px; color:var(--muted); margin-bottom:14px;">Enter your <code>RIYA_API_KEY</code> to unlock OSINT, Sandbox Execution, Rules &amp; Document Compilation.</p>
      <div class="form-row">
        <input id="apiKeyInput" type="password" class="grow" placeholder="Enter Operator API Key..." />
        <button class="btn" onclick="unlockConsole()">UNLOCK</button>
      </div>
      <div id="authError" style="font-family:var(--mono); font-size:11px; color:var(--rose);"></div>
    </div>
  </div>

  <header>
    <div class="brand">
      <div class="pulse-dot"></div>
      <div>
        <div class="brand-title">JOYA // TACTICAL INTELLIGENCE CONSOLE</div>
        <div class="brand-sub" id="sysSubline">OPERATOR: AJAY KUMAR AJ &bull; ${toolsCount} ACTIVE TOOLS &bull; VERIFIED PUBLIC TELEMETRY</div>
      </div>
    </div>
    <div class="nav-actions">
      <span class="chip ok" id="secChip">SEC: SSRF + SANDBOX + TRAVERSAL GUARD</span>
      <a class="chip" href="/spatial" target="_blank">3D GLOBE HUD &nearr;</a>
      <a class="chip" href="/ontology" target="_blank">ENTITY GRAPH &nearr;</a>
      <button class="chip" onclick="refreshWorldTelemetry(true)">REFRESH TELEMETRY</button>
    </div>
  </header>

  <div class="tabs">
    <button class="tab-btn active" onclick="switchTab('radar', this)">01 // WORLD TELEMETRY &amp; RADAR</button>
    <button class="tab-btn" onclick="switchTab('osint', this)">02 // OSINT RECON</button>
    <button class="tab-btn" onclick="switchTab('ops', this)">03 // OPERATOR CHAT &amp; SANDBOX</button>
    <button class="tab-btn" onclick="switchTab('docs', this)">04 // DOCS / SHEETS / PDF</button>
    <button class="tab-btn" onclick="switchTab('rules', this)">05 // AJAY'S RULES &amp; SECURITY</button>
  </div>

  <main>
    <!-- TAB 1: WORLD TELEMETRY -->
    <section id="tab-radar" class="tab-pane active">
      <div class="kpi-grid">
        <div class="card">
          <div class="card-label">ISS ORBITAL TELEMETRY</div>
          <div class="card-val" id="kpiIssCoords">Loading...</div>
          <div class="card-sub" id="kpiIssMeta">api.wheretheiss.at</div>
        </div>
        <div class="card">
          <div class="card-label">LIVE ADS-B AIRCRAFT</div>
          <div class="card-val" id="kpiFlights">--</div>
          <div class="card-sub" id="kpiFlightsSub">ADS-B transponders active</div>
        </div>
        <div class="card">
          <div class="card-label">USGS SEISMIC (24H M2.5+)</div>
          <div class="card-val" id="kpiQuakes">--</div>
          <div class="card-sub" id="kpiQuakeTop">earthquake.usgs.gov</div>
        </div>
        <div class="card">
          <div class="card-label">WORLD BANK MACRO (INDIA)</div>
          <div class="card-val" id="kpiMacro">--</div>
          <div class="card-sub" id="kpiOntology">Ontology nodes: --</div>
        </div>
      </div>

      <div class="split-2">
        <div class="card">
          <div class="section-head">
            <span class="section-title">LIVE GEOSPATIAL FEED RADAR (EQUIDISTANT PROJECTION)</span>
            <span class="chip" id="local3dBadge">LOCAL 3D (4173): CHECKING</span>
          </div>
          <div class="map-wrap">
            <canvas id="radarCanvas" width="900" height="420"></canvas>
          </div>
          <div class="legend">
            <span class="dot-iss">&bull; ISS Orbit</span>
            <span class="dot-flt">&bull; Live Flights (OpenSky)</span>
            <span class="dot-eq">&bull; Earthquakes M2.5+ (USGS)</span>
            <span class="dot-hub">&bull; Weather Hubs (Open-Meteo)</span>
          </div>
        </div>

        <div class="card">
          <div class="section-head">
            <span class="section-title">LIVE TELEMETRY STREAM</span>
            <span style="font-family:var(--mono); font-size:11px; color:var(--muted);" id="telUpdated">--</span>
          </div>
          <div class="feed-list" id="telemetryFeed">Loading public sensor feeds...</div>
        </div>
      </div>
    </section>

    <!-- TAB 2: OSINT RECON -->
    <section id="tab-osint" class="tab-pane">
      <div class="card" style="margin-bottom:14px;">
        <div class="section-head">
          <span class="section-title">PUBLIC OSINT &amp; INFRASTRUCTURE RECON ENGINE</span>
          <span style="font-family:var(--mono); font-size:11px; color:var(--muted);">GitHub &bull; DNS/MX/SPF/DMARC &bull; Live TLS &bull; RDAP &bull; Gravatar &bull; Wikipedia/Wikidata/News</span>
        </div>
        <div class="presets">
          <button class="preset-pill" onclick="runOsintPreset('Ajaykumar106', 'developer')">GitHub: Ajaykumar106</button>
          <button class="preset-pill" onclick="runOsintPreset('zerodha.com', 'company')">Domain: zerodha.com</button>
          <button class="preset-pill" onclick="runOsintPreset('torvalds@linux-foundation.org', 'email')">Email: torvalds@linux-foundation.org</button>
          <button class="preset-pill" onclick="runOsintPreset('Elon Musk', 'entity')">Entity: Elon Musk</button>
        </div>
        <div class="form-row">
          <input id="osintTarget" class="grow" placeholder="Enter GitHub handle, domain (zerodha.com), email, or public person/company..." />
          <select id="osintType">
            <option value="auto">Auto Detect</option>
            <option value="developer">GitHub Developer</option>
            <option value="company">Company / Domain</option>
            <option value="email">Email Footprint</option>
            <option value="entity">Public Entity / Person</option>
          </select>
          <button id="osintBtn" class="btn" onclick="executeOsint()">RUN RECON</button>
        </div>
        <div id="osintCards" class="intel-grid"></div>
        <pre id="osintOutput" class="out-box">Select a preset or enter a public target above to inspect real verified OSINT.</pre>
      </div>
    </section>

    <!-- TAB 3: OPERATOR CHAT & SANDBOX -->
    <section id="tab-ops" class="tab-pane">
      <div class="split-eq">
        <div class="card">
          <div class="section-head">
            <span class="section-title">JOYA OPERATOR COMMAND TERMINAL</span>
            <span style="font-family:var(--mono); font-size:11px; color:var(--emerald);" id="chatProviderTag">Custom Rules Active</span>
          </div>
          <div class="chat-log" id="chatLog">
            <div class="msg joya"><div class="msg-meta">JOYA // READY</div>Joya online hai, Ajay. Koi fluff nahi—command bhejiye.</div>
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <input id="chatInput" class="grow" placeholder="Ask live research, world data, analysis, or execute task..." onkeydown="if(event.key==='Enter')sendChat()" />
            <button id="chatBtn" class="btn" onclick="sendChat()">EXECUTE</button>
          </div>
        </div>

        <div class="card">
          <div class="section-head">
            <span class="section-title">ISOLATED SANDBOX RUNNER (JS / PYTHON)</span>
            <select id="sbLang" style="padding:5px 8px;">
              <option value="javascript">JavaScript (Node)</option>
              <option value="python">Python 3</option>
            </select>
          </div>
          <textarea id="sbCode" rows="12" style="width:100%; margin-bottom:10px;">const data = [142.5, 198.2, 231.9, 289.4];
const growth = (((data[3] - data[0]) / data[0]) * 100).toFixed(2);
console.log(JSON.stringify({ samples: data.length, growthPct: Number(growth), status: 'verified' }));</textarea>
          <div class="form-row">
            <button id="sbBtn" class="btn" onclick="runSandbox()">RUN IN SANDBOX</button>
          </div>
          <pre id="sbOutput" class="out-box" style="max-height:170px;">Sandbox idle. Code executes strictly inside riya_sandbox.</pre>
        </div>
      </div>
    </section>

    <!-- TAB 4: DOCS / SHEETS / PDF -->
    <section id="tab-docs" class="tab-pane">
      <div class="card">
        <div class="section-head">
          <span class="section-title">VERIFIED DOCUMENT, SPREADSHEET &amp; PDF COMPILER</span>
          <span style="font-family:var(--mono); font-size:11px; color:var(--muted);">Zero-placeholder binary generation (.pdf / .docx / .xlsx)</span>
        </div>
        <div class="form-row">
          <select id="docFormat" onchange="toggleDocFields()">
            <option value="pdf">PDF Report (.pdf)</option>
            <option value="docx">Word Document (.docx)</option>
            <option value="xlsx">Excel Spreadsheet (.xlsx)</option>
          </select>
          <select id="docStyle">
            <option value="dark_hud">Style: Dark Tactical HUD</option>
            <option value="modern">Style: Modern Executive</option>
            <option value="magazine">Style: Magazine</option>
            <option value="wordpad">Style: WordPad Clean</option>
            <option value="minimal">Style: Minimalist</option>
          </select>
          <input id="docTitle" class="grow" value="Q4 Operational Intelligence Briefing" placeholder="Document Title..." />
          <button id="docBtn" class="btn" onclick="compileDocument()">COMPILE &amp; DOWNLOAD</button>
        </div>
        <textarea id="docBody" rows="12" style="width:100%; margin-bottom:10px;"># Executive Summary
Live intelligence feeds verified via Joya Console.

## Key Operational Vectors
- OpenSky ADS-B transponder telemetry active
- USGS M2.5+ global seismic feed nominal
- Domain TLS + RDAP verification operational

## Recommendations
- Enforce RIYA_API_KEY on public Render deployment
- Keep custom rules synced in Neon pgvector</textarea>
        <pre id="docStatus" class="out-box" style="max-height:110px;">Ready. Generated files download directly from /api/doc-compile.</pre>
      </div>
    </section>

    <!-- TAB 5: AJAY'S RULES & SECURITY -->
    <section id="tab-rules" class="tab-pane">
      <div class="split-eq">
        <div class="card">
          <div class="section-head">
            <span class="section-title">AJAY'S PRIORITY RULES ENGINE</span>
            <button class="btn secondary" onclick="loadRules()">RELOAD</button>
          </div>
          <p style="font-size:12px; color:var(--muted); margin-bottom:10px;">Every rule added here is injected directly at highest priority into Joya's live system prompt across Web Console and Telegram.</p>
          <div class="form-row">
            <input id="newRuleInput" class="grow" placeholder="Add new mandatory rule (e.g. Always reply with bullet points and source links)..." />
            <button class="btn" onclick="addRule()">ADD RULE</button>
          </div>
          <div id="rulesList" class="feed-list" style="max-height:330px;">Loading active rules...</div>
        </div>

        <div class="card">
          <div class="section-head">
            <span class="section-title">REAL SECURITY &amp; CAPABILITY BOUNDARIES</span>
          </div>
          <div class="sec-badge"><span>SSRF Guard (Private IP / Metadata Block)</span><span style="color:var(--emerald);">ENFORCED</span></div>
          <div class="sec-badge"><span>Sandbox Working Dir (riya_sandbox)</span><span style="color:var(--emerald);">ISOLATED</span></div>
          <div class="sec-badge"><span>GitHub Path Traversal (.env / ..)</span><span style="color:var(--emerald);">BLOCKED</span></div>
          <div class="sec-badge"><span>Admin Auth Mode (RIYA_API_KEY)</span><span id="authModeVal" style="color:var(--amber);">CHECKING...</span></div>
          <div class="sec-badge"><span>Leaked / Hacked Private PII Access</span><span style="color:var(--rose);">DISABLED (PUBLIC OSINT ONLY)</span></div>
          <div class="sec-badge"><span>Piracy / Copyright Bypass</span><span style="color:var(--rose);">DISABLED</span></div>
          <div style="margin-top:14px;">
            <div class="section-title" style="margin-bottom:8px;">RECENT VECTOR MEMORIES</div>
            <pre id="memBox" class="out-box" style="max-height:175px;">Loading memory snapshot...</pre>
          </div>
        </div>
      </div>
    </section>
  </main>

  <script>
    const CONTINENTS = ${polygonsJson};
    const SELF_URL = ${JSON.stringify(selfUrl)};
    let apiKey = sessionStorage.getItem('joya_api_key') || '';
    let chatHistory = [];
    let latestTelemetry = null;

    function esc(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function authHeaders(extra = {}) {
      const h = { 'Content-Type': 'application/json', ...extra };
      if (apiKey) h['x-api-key'] = apiKey;
      return h;
    }

    function switchTab(id, btn) {
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('tab-' + id).classList.add('active');
      btn.classList.add('active');
      if (id === 'rules') { loadRules(); loadMemories(); }
      if (id === 'radar' && latestTelemetry) drawRadar(latestTelemetry);
    }

    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/console/status');
        const d = await res.json();
        document.getElementById('authModeVal').textContent = d.authRequired ? 'STRICT TOKEN REQUIRED' : 'OPEN RATE-LIMITED (SET RIYA_API_KEY FOR LOCK)';
        if (d.authRequired) {
          document.getElementById('secChip').textContent = 'LOCKED // API KEY REQUIRED';
          document.getElementById('secChip').className = 'chip lock';
          if (!apiKey) {
            document.getElementById('authOverlay').style.display = 'flex';
            return false;
          }
          const verify = await fetch('/api/console/verify', { method: 'POST', headers: authHeaders() });
          if (!verify.ok) {
            sessionStorage.removeItem('joya_api_key');
            apiKey = '';
            document.getElementById('authOverlay').style.display = 'flex';
            return false;
          }
          document.getElementById('secChip').textContent = 'AUTHENTICATED // KEY VERIFIED';
          document.getElementById('secChip').className = 'chip ok';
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
        document.getElementById('secChip').textContent = 'AUTHENTICATED // KEY VERIFIED';
        document.getElementById('secChip').className = 'chip ok';
        refreshWorldTelemetry(true);
        loadRules();
      } else {
        apiKey = '';
        document.getElementById('authError').textContent = 'Invalid RIYA_API_KEY.';
      }
    }

    function project(lon, lat, w, h) {
      return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
    }

    function drawRadar(t) {
      const canvas = document.getElementById('radarCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.fillStyle = '#02050b';
      ctx.fillRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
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
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
      ctx.lineWidth = 1.2;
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
        ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      });

      // Weather Hubs
      (t.weather || []).forEach(hub => {
        const [x, y] = project(hub.lon, hub.lat, w, h);
        ctx.fillStyle = '#10b981';
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.font = '10px monospace';
        ctx.fillStyle = '#a7f3d0';
        ctx.fillText(hub.city + ' ' + (hub.tempC ?? '-') + 'C', x + 7, y + 3);
      });

      // Earthquakes
      (t.quakes?.events || []).forEach(q => {
        const [x, y] = project(q.lon, q.lat, w, h);
        const r = Math.max(4, (q.mag || 3) * 1.8);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      });

      // ISS
      if (t.iss) {
        const [x, y] = project(t.iss.lon, t.iss.lat, w, h);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#67e8f9';
        ctx.fillText('ISS (' + t.iss.lat + ', ' + t.iss.lon + ')', x + 10, y - 8);
      }
    }

    async function refreshWorldTelemetry() {
      try {
        const res = await fetch('/api/world-telemetry');
        const t = await res.json();
        latestTelemetry = t;
        document.getElementById('telUpdated').textContent = 'UPDATED ' + new Date(t.timestamp).toLocaleTimeString();

        if (t.iss) {
          document.getElementById('kpiIssCoords').textContent = t.iss.lat + '°, ' + t.iss.lon + '°';
          document.getElementById('kpiIssMeta').textContent = 'ALT ' + t.iss.altitudeKm + ' km • VEL ' + t.iss.velocityKmh + ' km/h';
        } else {
          document.getElementById('kpiIssCoords').textContent = 'OFFLINE';
        }

        document.getElementById('kpiFlights').textContent = t.flights?.totalActive ? t.flights.totalActive.toLocaleString() : 'RATE-LIMITED';
        document.getElementById('kpiFlightsSub').textContent = (t.flights?.sample?.length || 0) + ' plotted on radar';

        document.getElementById('kpiQuakes').textContent = String(t.quakes?.total24h ?? 0);
        const topQ = t.quakes?.events?.[0];
        document.getElementById('kpiQuakeTop').textContent = topQ ? ('M' + topQ.mag + ' ' + topQ.place) : 'USGS 24h feed';

        document.getElementById('kpiMacro').textContent = t.macro ? (t.macro.value + (t.macro.unit ? ' ' + t.macro.unit : '%') + ' (' + t.macro.year + ')') : 'N/A';
        document.getElementById('kpiOntology').textContent = 'Ontology: ' + (t.ontology?.nodes || 0) + ' nodes / ' + (t.ontology?.edges || 0) + ' edges';

        const lBadge = document.getElementById('local3dBadge');
        if (t.local3dViewer?.reachable) {
          lBadge.textContent = 'LOCAL 3D GLOBE (4173): ONLINE';
          lBadge.className = 'chip ok';
        } else {
          lBadge.textContent = '3D WEBGL HUD: /spatial';
        }

        const feedEl = document.getElementById('telemetryFeed');
        const items = [];
        if (t.iss) {
          items.push('<div class="feed-item"><strong>[ORBIT] ISS Telemetry</strong><div class="feed-meta">Lat ' + t.iss.lat + ' / Lon ' + t.iss.lon + ' • ' + t.iss.altitudeKm + ' km • ' + esc(t.iss.visibility) + '</div></div>');
        }
        (t.quakes?.events || []).slice(0, 6).forEach(q => {
          items.push('<div class="feed-item"><strong>[SEISMIC M' + esc(q.mag) + '] ' + esc(q.place) + '</strong><div class="feed-meta">Depth ' + esc(q.depthKm) + ' km • ' + esc(q.time) + '</div></div>');
        });
        (t.flights?.sample || []).slice(0, 6).forEach(f => {
          items.push('<div class="feed-item"><strong>[ADS-B] ' + esc(f.callsign) + ' (' + esc(f.country) + ')</strong><div class="feed-meta">' + f.lat + ', ' + f.lon + ' • Alt ' + (f.altitudeM ?? '?') + 'm • Vel ' + (f.velocityMs ?? '?') + 'm/s</div></div>');
        });
        (t.weather || []).forEach(w => {
          items.push('<div class="feed-item"><strong>[WEATHER] ' + esc(w.city) + '</strong><div class="feed-meta">Temp ' + esc(w.tempC) + '°C • Wind ' + esc(w.windKmh) + ' km/h</div></div>');
        });
        feedEl.innerHTML = items.join('');
        drawRadar(t);
      } catch (e) {
        document.getElementById('telemetryFeed').textContent = 'Telemetry fetch failed: ' + e.message;
      }
    }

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
      out.textContent = 'Running public OSINT probe against "' + target + '"...';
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
          cardHtml.push('<div class="card"><div class="card-label">CLASSIFICATION</div><div class="card-val">' + esc(intel.type.toUpperCase()) + '</div><div class="card-sub">' + esc(subject) + '</div></div>');
        }
        if (intel.type === 'company') {
          cardHtml.push('<div class="card"><div class="card-label">TLS / RDAP STATUS</div><div class="card-val">' + esc(intel.tlsCert?.issuer || 'Verified HTTPS') + '</div><div class="card-sub">Registered: ' + esc(intel.rdapInfo?.registered || 'N/A') + ' • Exp: ' + esc(intel.tlsCert?.validTo || 'N/A') + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">DNS / INFRASTRUCTURE</div><div class="card-val">' + esc((intel.aRecords || [])[0] || intel.cdn || 'DNS Active') + '</div><div class="card-sub">CDN: ' + esc(intel.cdn) + ' • Mail: ' + esc(intel.mailProvider) + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">MAIL SECURITY</div><div class="card-val">' + esc(intel.securityHeadersScore || 'N/A') + '</div><div class="card-sub">SPF: ' + (intel.spfRecord ? 'YES' : 'NO') + ' • DMARC: ' + (intel.dmarcRecord ? 'YES' : 'NO') + '</div></div>');
        }
        if (intel.type === 'developer') {
          cardHtml.push('<div class="card"><div class="card-label">GITHUB IDENTITY</div><div class="card-val">' + esc(intel.name || intel.username) + '</div><div class="card-sub">' + esc(intel.location) + ' • ' + esc(intel.accountAgeYears) + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">REPOSITORY METRICS</div><div class="card-val">' + esc(intel.publicRepos) + ' Repos</div><div class="card-sub">Followers: ' + esc(intel.followers) + ' • Stars: ' + esc(intel.totalStarsOnRecent) + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">PRIMARY STACK</div><div class="card-val">' + esc((intel.primaryLanguages || [])[0] || 'Multi-Lang') + '</div><div class="card-sub">' + esc((intel.primaryLanguages || []).join(', ')) + '</div></div>');
        }
        if (intel.type === 'email') {
          cardHtml.push('<div class="card"><div class="card-label">MAIL INFRASTRUCTURE</div><div class="card-val">' + esc(intel.mailProvider || 'Custom') + '</div><div class="card-sub">SPF: ' + (intel.spfRecord ? 'YES' : 'NO') + ' • DMARC: ' + (intel.dmarcRecord ? 'YES' : 'NO') + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">PUBLIC FOOTPRINT</div><div class="card-val">' + esc(intel.githubUser?.login || intel.gravatarProfile?.displayName || 'MX Only') + '</div><div class="card-sub">GitHub: ' + (intel.githubUser ? 'Matched' : 'None') + ' • Gravatar: ' + (intel.gravatarProfile ? 'Found' : 'None') + '</div></div>');
        }
        if (intel.type === 'entity') {
          cardHtml.push('<div class="card"><div class="card-label">WIKIDATA / WIKIPEDIA</div><div class="card-val">' + esc(intel.entity) + '</div><div class="card-sub">' + esc(intel.description) + '</div></div>');
          cardHtml.push('<div class="card"><div class="card-label">NEWS &amp; SOURCES</div><div class="card-val">' + esc((intel.recentHeadlines || []).length) + ' Headlines</div><div class="card-sub">' + esc((intel.recentHeadlines?.[0]?.title || '').slice(0, 90)) + '</div></div>');
        }
        cards.innerHTML = cardHtml.join('');
        out.textContent = (data.summaryText ? data.summaryText + '\\n\\n' : '') + JSON.stringify(intel, null, 2);
      } catch (e) {
        out.textContent = 'OSINT Error: ' + e.message;
      } finally {
        btn.disabled = false;
      }
    }

    async function sendChat() {
      const inp = document.getElementById('chatInput');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      const log = document.getElementById('chatLog');
      log.innerHTML += '<div class="msg user"><div class="msg-meta">AJAY</div>' + esc(text) + '</div>';
      chatHistory.push({ role: 'user', content: text });
      const btn = document.getElementById('chatBtn');
      btn.disabled = true;
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ messages: chatHistory.slice(-10), userName: 'Ajay' })
        });
        const d = await res.json();
        const reply = d.reply || d.error || 'No response';
        chatHistory.push({ role: 'assistant', content: reply });
        log.innerHTML += '<div class="msg joya"><div class="msg-meta">JOYA • MEMORIES: ' + (d.retrievedMemoriesCount ?? 0) + '</div>' + esc(reply) + '</div>';
        log.scrollTop = log.scrollHeight;
      } catch (e) {
        log.innerHTML += '<div class="msg joya"><div class="msg-meta">ERROR</div>' + esc(e.message) + '</div>';
      } finally {
        btn.disabled = false;
      }
    }

    async function runSandbox() {
      const language = document.getElementById('sbLang').value;
      const code = document.getElementById('sbCode').value;
      const out = document.getElementById('sbOutput');
      const btn = document.getElementById('sbBtn');
      btn.disabled = true;
      out.textContent = 'Executing in isolated sandbox...';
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
      }
    }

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
        status.textContent = 'SUCCESS: Compiled & downloaded ' + format.toUpperCase() + ' (' + blob.size + ' bytes).';
      } catch (e) {
        status.textContent = 'Compile Error: ' + e.message;
      } finally {
        btn.disabled = false;
      }
    }

    async function loadRules() {
      const box = document.getElementById('rulesList');
      try {
        const res = await fetch('/api/rules');
        const d = await res.json();
        if (!d.rules || !d.rules.length) {
          box.innerHTML = '<div class="feed-item">No custom rules set yet.</div>';
          return;
        }
        box.innerHTML = d.rules.map((r, i) =>
          '<div class="feed-item" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div><strong>RULE #' + (i + 1) + '</strong><div class="feed-meta" style="color:#e2e8f0;">' + esc(r.content || r.rule) + '</div></div>' +
          (r.removable !== false ? '<button class="btn danger" onclick="deleteRule(\\'' + esc(r.id) + '\\')">DEL</button>' : '<span class="chip">CORE</span>') +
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
        alert('Failed to add rule (check operator API key).');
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
        document.getElementById('memBox').textContent = JSON.stringify((d.memories || []).slice(0, 8), null, 2);
      } catch (e) {
        document.getElementById('memBox').textContent = 'Memories unavailable: ' + e.message;
      }
    }

    (async () => {
      const ok = await checkAuthStatus();
      if (ok) refreshWorldTelemetry();
    })();
  </script>
</body>
</html>`;
}

module.exports = {
  fetchWorldTelemetry,
  renderConsoleHtml
};
