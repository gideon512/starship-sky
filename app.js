(() => {
  "use strict";
  const sat = window.satellite;

  const PUBLIC_URL = "https://gideon512.github.io/starship-sky/";
  const DEORBIT_UTC_MS = Date.parse("2026-12-22T18:49:00Z");

  const DEFAULT_OBS = {
    name: "Okacuito River Camp, Namibia",
    lat: -18.0366,
    lon: 20.8426,
    altKm: 1.051,
    isGps: false
  };

  // Real published CelesTrak Supplemental GP (SpaceX post-deployment state vector for Starlink Group 31-3 / Starship Flight 16, launch 2026-292)
  const DEFAULT_TLE = {
    name: "STARLINK-G31-3 SINGLE (Starship F16 orbit)",
    line1: "1 72001C 26292B   26355.92770613  .00612080  00000+0  10173-2 0    00",
    line2: "2 72001  30.5016 188.4649 0009833 358.5233 349.3919 16.01427424    19",
    source: "CelesTrak SupGP (SpaceX post-deployment state vector, 2026-292B)",
    sourceUrl: "https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink-g31-3&FORMAT=tle",
    fetchedAt: "2026-12-22T06:52:00Z",
    note: "USSPACECOM has not yet issued a separate GP TLE for Ship 43. Because Ship 43 deployed Starlink Group 31-3 at 22:15:53 UTC on 21 Dec, Ship 43 shares this exact orbital plane (30.50 deg, ~274 km); along-track timing may drift +-1 to 5 min by evening."
  };

  const BRIGHT_STARS = [
    ["Sirius", 6.752, -16.716, -1.46],
    ["Canopus", 6.399, -52.696, -0.74],
    ["Rigil Kent", 14.660, -60.834, -0.27],
    ["Arcturus", 14.261, 19.182, -0.05],
    ["Vega", 18.616, 38.784, 0.03],
    ["Capella", 5.278, 45.998, 0.08],
    ["Rigel", 5.242, -8.202, 0.13],
    ["Procyon", 7.655, 5.225, 0.34],
    ["Achernar", 1.629, -57.237, 0.46],
    ["Betelgeuse", 5.919, 7.407, 0.50],
    ["Hadar", 14.064, -60.373, 0.61],
    ["Altair", 19.846, 8.868, 0.76],
    ["Acrux", 12.443, -63.099, 0.77],
    ["Aldebaran", 4.599, 16.509, 0.86],
    ["Antares", 16.490, -26.432, 0.96],
    ["Spica", 13.420, -11.161, 0.97],
    ["Pollux", 7.755, 28.026, 1.14],
    ["Fomalhaut", 22.961, -29.622, 1.16],
    ["Mimosa", 12.795, -59.689, 1.25],
    ["Deneb", 20.690, 45.280, 1.25],
    ["Regulus", 10.140, 11.967, 1.35],
    ["Adhara", 6.977, -28.972, 1.50],
    ["Castor", 7.577, 31.888, 1.58],
    ["Gacrux", 12.519, -57.113, 1.63],
    ["Shaula", 17.560, -37.104, 1.62],
    ["Bellatrix", 5.419, 6.350, 1.64],
    ["Alnilam", 5.603, -1.202, 1.69],
    ["Alnair", 22.137, -46.961, 1.74],
    ["Alnitak", 5.679, -1.943, 1.77],
    ["Mintaka", 5.533, -0.299, 2.23],
    ["Saiph", 5.796, -9.670, 2.09],
    ["Miaplacidus", 9.220, -69.717, 1.67],
    ["Suhail", 9.133, -43.433, 2.21],
    ["Avior", 8.375, -59.509, 1.86],
    ["Atria", 16.811, -69.028, 1.91],
    ["Peacock", 20.427, -56.735, 1.94],
    ["Diphda", 0.726, -17.987, 2.04],
    ["Nunki", 18.921, -26.297, 2.05],
    ["Alphard", 9.460, -8.659, 1.98],
    ["Mirzam", 6.378, -17.956, 1.98]
  ];

  let obs = loadJson("ss16_obs", DEFAULT_OBS);
  let tle = loadJson("ss16_tle", DEFAULT_TLE);
  let satrec = null;
  let passes = [];
  let selectedPassIdx = -1;

  let camAz = 305;
  let camEl = 20;
  let sensorActive = false;
  let calOffsetDeg = Number(localStorage.getItem("ss16_cal") || 0);
  let smoothAz = camAz, smoothEl = camEl;
  let hasSensorReading = false;

  let previewMode = false;
  let previewPlaying = false;
  let previewStartMs = 0, previewEndMs = 0, previewCurrentMs = 0;
  let lastFrameMs = performance.now();

  function loadJson(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : Object.assign({}, fallback); }
    catch { return Object.assign({}, fallback); }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  function norm360(a) { return ((a % 360) + 360) % 360; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function dir16(az) {
    const d = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
    return d[Math.round(norm360(az) / 22.5) % 16];
  }
  function fmtCAT(ms, withDate) {
    const t = new Date(ms + 2 * 3600 * 1000);
    const iso = t.toISOString();
    if (!withDate) return iso.slice(11, 19);
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return t.getUTCDate() + " " + months[t.getUTCMonth()] + " " + iso.slice(11, 16);
  }
  function fmtCATShort(ms) {
    const t = new Date(ms + 2 * 3600 * 1000);
    return t.toISOString().slice(11, 16);
  }
  function parseTleEpochMs(line1) {
    const yr2 = parseInt(line1.slice(18, 20), 10);
    const doy = parseFloat(line1.slice(20, 32));
    const yr = yr2 < 57 ? 2000 + yr2 : 1900 + yr2;
    return Date.UTC(yr, 0, 1) + (doy - 1) * 86400000;
  }
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function sunEciKm(date) {
    const jd = date.getTime() / 86400000 + 2440587.5;
    const n = jd - 2451545.0;
    const L = (280.460 + 0.9856474 * n) % 360;
    const g = ((357.528 + 0.9856003 * n) % 360) * D2R;
    const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
    const eps = (23.439 - 0.0000004 * n) * D2R;
    const R = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * 149597870.7;
    return { x: R * Math.cos(lam), y: R * Math.cos(eps) * Math.sin(lam), z: R * Math.sin(eps) * Math.sin(lam) };
  }
  function isSatSunlit(satEci, sunEci) {
    const R_E = 6378.137;
    const sNorm = Math.hypot(sunEci.x, sunEci.y, sunEci.z);
    const ux = sunEci.x / sNorm, uy = sunEci.y / sNorm, uz = sunEci.z / sNorm;
    const dotV = satEci.x * ux + satEci.y * uy + satEci.z * uz;
    if (dotV > 0) return true;
    const perpSq = (satEci.x * satEci.x + satEci.y * satEci.y + satEci.z * satEci.z) - dotV * dotV;
    return Math.sqrt(Math.max(0, perpSq)) > R_E;
  }
  function getSatState(ms) {
    if (!satrec) return null;
    const d = new Date(ms);
    const pv = sat.propagate(satrec, d);
    if (!pv || !pv.position) return null;
    const gmst = sat.gstime(d);
    const obsGd = { longitude: obs.lon * D2R, latitude: obs.lat * D2R, height: obs.altKm };
    const ecf = sat.eciToEcf(pv.position, gmst);
    const look = sat.ecfToLookAngles(obsGd, ecf);
    const geo = sat.eciToGeodetic(pv.position, gmst);
    const sunEci = sunEciKm(d);
    const sunEcf = sat.eciToEcf(sunEci, gmst);
    const sunLook = sat.ecfToLookAngles(obsGd, sunEcf);
    return {
      az: norm360(look.azimuth * R2D),
      el: look.elevation * R2D,
      rangeKm: look.rangeSat,
      altKm: geo.height,
      sunlit: isSatSunlit(pv.position, sunEci),
      sunEl: sunLook.elevation * R2D,
      gmst
    };
  }
  function raDecToAzEl(raHours, decDeg, gmstRad) {
    const raRad = raHours * 15 * D2R;
    const decRad = decDeg * D2R;
    const latRad = obs.lat * D2R;
    const lonRad = obs.lon * D2R;
    const lst = gmstRad + lonRad;
    const ha = lst - raRad;
    const sinEl = Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(ha);
    const el = Math.asin(clamp(sinEl, -1, 1));
    const y = -Math.sin(ha) * Math.cos(decRad);
    const x = Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(ha);
    const az = norm360(Math.atan2(y, x) * R2D);
    return { az, el: el * R2D };
  }

  function computePasses() {
    passes = [];
    if (!satrec) return;
    const now = Date.now();
    const startMs = now - 30 * 60 * 1000;
    const endMs = now + 36 * 3600 * 1000;
    const stepMs = 10000;

    let inPass = false;
    let cur = null;
    for (let t = startMs; t <= endMs; t += stepMs) {
      const st = getSatState(t);
      if (!st) continue;
      if (st.el > 0 && !inPass) {
        inPass = true;
        cur = {
          riseMs: t, riseAz: st.az,
          maxMs: t, maxEl: st.el, maxAz: st.az, maxSunEl: st.sunEl, maxSunlit: st.sunlit,
          setMs: t, setAz: st.az,
          sunlitStartMs: st.sunlit ? t : null,
          sunlitEndMs: st.sunlit ? t : null,
          sunlitMaxEl: st.sunlit ? st.el : -99,
          sunlitDark: (st.sunlit && st.sunEl < -6),
          anySunlit: st.sunlit,
          points: [{ t, az: st.az, el: st.el, sunlit: st.sunlit }]
        };
      } else if (st.el > 0 && inPass) {
        cur.points.push({ t, az: st.az, el: st.el, sunlit: st.sunlit });
        if (st.el > cur.maxEl) {
          cur.maxEl = st.el; cur.maxMs = t; cur.maxAz = st.az; cur.maxSunEl = st.sunEl; cur.maxSunlit = st.sunlit;
        }
        if (st.sunlit) {
          cur.anySunlit = true;
          if (cur.sunlitStartMs === null) cur.sunlitStartMs = t;
          cur.sunlitEndMs = t;
          if (st.el > cur.sunlitMaxEl) cur.sunlitMaxEl = st.el;
          if (st.sunEl < -6) cur.sunlitDark = true;
        }
        cur.setMs = t; cur.setAz = st.az;
      } else if (st.el <= 0 && inPass) {
        inPass = false;
        finalizePass(cur);
        passes.push(cur);
        cur = null;
      }
    }
    if (cur) { finalizePass(cur); passes.push(cur); }

    const upcoming = passes.findIndex(p => p.setMs > now && p.visType === "visible" && p.beforeDeorbit);
    const anyVis = passes.findIndex(p => p.setMs > now && p.visType === "visible");
    const nextAny = passes.findIndex(p => p.setMs > now);
    selectedPassIdx = upcoming >= 0 ? upcoming : (anyVis >= 0 ? anyVis : (nextAny >= 0 ? nextAny : 0));

    renderPassList();
    updateNextBanner();
  }

  function finalizePass(p) {
    p.beforeDeorbit = p.riseMs < DEORBIT_UTC_MS;
    if (p.maxSunEl > 0) {
      p.visType = "daylight";
      p.visLabel = "Daylight (not visible)";
    } else if (p.sunlitDark) {
      p.visType = "visible";
      p.visLabel = "Visible · Sunlit in Dark Sky";
    } else if (p.anySunlit && p.maxSunEl <= 0) {
      p.visType = "twilight";
      p.visLabel = "Twilight · Sunlit";
    } else {
      p.visType = "eclipsed";
      p.visLabel = "Eclipsed (Earth shadow)";
    }
  }

  function initSatrec() {
    try {
      satrec = sat.twoline2satrec(tle.line1.trim(), tle.line2.trim());
      if (satrec.error) throw new Error("SGP4 error " + satrec.error);
      updateTleMetaUI();
      computePasses();
      return true;
    } catch (err) {
      showToast("Invalid TLE: " + err.message);
      return false;
    }
  }

  function updateObsUI() {
    const label = obs.isGps
      ? "My GPS (" + obs.lat.toFixed(4) + "°, " + obs.lon.toFixed(4) + "°)"
      : obs.name + " (" + obs.lat.toFixed(2) + "°, " + obs.lon.toFixed(2) + "°)";
    document.getElementById("locLabel").textContent = label;
    document.getElementById("obsSummary").textContent =
      obs.name + " (" + obs.lat.toFixed(4) + "°, " + obs.lon.toFixed(4) + "°, " + Math.round(obs.altKm * 1000) + " m)";
  }

  function updateTleMetaUI() {
    const epMs = parseTleEpochMs(tle.line1);
    const inc = tle.line2.slice(8, 16).trim();
    const mm = parseFloat(tle.line2.slice(52, 63));
    const periodMin = (1440 / mm).toFixed(1);
    document.getElementById("tleMetaText").innerHTML =
      "Object: <strong>" + tle.name + "</strong><br>" +
      "Epoch: <strong>" + new Date(epMs).toISOString().replace("T", " ").slice(0, 19) + " UTC</strong> (" + fmtCAT(epMs, true) + " CAT)<br>" +
      "Orbit: <strong>" + inc + "° inclination</strong> · ~" + periodMin + " min period<br>" +
      "Source: <strong>" + tle.source + "</strong><br>" +
      "Updated: " + new Date(tle.fetchedAt).toISOString().replace("T", " ").slice(0, 16) + " UTC<br>" +
      (tle.note ? '<div style="margin-top:5px;color:var(--text)">' + tle.note + "</div>" : "");
    document.getElementById("tleTextarea").value = tle.name + "\n" + tle.line1 + "\n" + tle.line2;
  }

  function updateNextBanner() {
    const head = document.getElementById("nextHeadline");
    const sub = document.getElementById("nextSub");
    const btn = document.getElementById("btnQuickPreview");
    if (!passes.length || selectedPassIdx < 0) {
      head.innerHTML = "<strong>No visible pass</strong> found in the next 36 hours.";
      sub.textContent = "Check Orbital Data or try refreshing TLE from CelesTrak.";
      btn.style.display = "none";
      return;
    }
    const p = passes[selectedPassIdx];
    btn.style.display = "";
    const tag = p.visType === "visible" ? "★ Best Visible Pass" : (p.visType === "twilight" ? "Twilight Pass" : "Selected Pass");
    head.innerHTML = tag + ": <strong>" + fmtCAT(p.riseMs, true) + " CAT</strong> · Max " + p.maxEl.toFixed(0) + "° " + dir16(p.maxAz);
    if (p.visType === "visible" && p.sunlitEndMs && p.sunlitEndMs < p.setMs - 15000) {
      sub.textContent = "Sunlit " + fmtCATShort(p.sunlitStartMs) + "–" + fmtCAT(p.sunlitEndMs).slice(0, 8) + " CAT in " + dir16(p.riseAz) + " (up to " + p.sunlitMaxEl.toFixed(0) + "°), then enters Earth shadow";
    } else if (p.visType === "visible") {
      sub.textContent = "Rises " + dir16(p.riseAz) + " (" + Math.round(p.riseAz) + "°) → Sets " + dir16(p.setAz) + " (" + Math.round(p.setAz) + "°) · Sunlit in dark sky";
    } else {
      sub.textContent = p.visLabel + " · Rises " + dir16(p.riseAz) + " → Sets " + dir16(p.setAz);
    }
  }

  function renderPassList() {
    const container = document.getElementById("passList");
    const now = Date.now();
    const upcoming = passes.filter(p => p.setMs > now - 15 * 60 * 1000);
    const anyVisibleBeforeDeorbit = upcoming.some(p => (p.visType === "visible" || p.visType === "twilight") && p.beforeDeorbit);

    let html = "";
    if (!upcoming.length) {
      html = '<div class="info-box warn"><strong>No upcoming passes</strong> predicted over ' + obs.name + " in the next 36 hours.</div>";
    } else if (!anyVisibleBeforeDeorbit) {
      html += '<div class="info-box warn"><strong>No sunlit dark-sky pass before planned deorbit (~20:49 CAT):</strong> all remaining passes before deorbit are in daylight or Earth shadow.</div>';
    }

    upcoming.forEach(p => {
      const idx = passes.indexOf(p);
      const isSel = idx === selectedPassIdx;
      const badgeCls = p.visType === "visible" ? "sunlit" : (p.visType === "daylight" ? "day" : "shadow");
      const missionTag = p.beforeDeorbit
        ? '<span class="badge" style="background:rgba(62,230,138,0.16);color:var(--green);border:1px solid rgba(62,230,138,0.4)">In Orbit</span>'
        : '<span class="badge below">After Planned Deorbit (~20:49 CAT)</span>';
      const eclipseNote = (p.visType === "visible" && p.sunlitEndMs && p.sunlitEndMs < p.setMs - 15000)
        ? "<br><strong>Sunlit window:</strong> " + fmtCAT(p.sunlitStartMs) + " → " + fmtCAT(p.sunlitEndMs) + " CAT (climbs 0° → " + p.sunlitMaxEl.toFixed(1) + "° in " + dir16(p.riseAz) + "/NW, then eclipses into Earth shadow before max elevation)."
        : "";

      html +=
        '<div class="pass-card ' + (p.visType === "visible" ? "visible-pass" : "") + " " + (isSel ? "selected" : "") + '">' +
          '<div class="pass-top">' +
            '<div class="pass-time">' + fmtCAT(p.riseMs, true) + " → " + fmtCATShort(p.setMs) + " CAT</div>" +
            '<span class="badge ' + badgeCls + '">' + p.visLabel + "</span>" +
          "</div>" +
          '<div class="row-split">' + missionTag + "</div>" +
          '<div class="pass-meta">' +
            "<strong>Max Elevation:</strong> " + p.maxEl.toFixed(1) + "° at " + fmtCAT(p.maxMs) + " CAT (" + dir16(p.maxAz) + " " + Math.round(p.maxAz) + "°)<br>" +
            "<strong>Path:</strong> Rises " + dir16(p.riseAz) + " (" + Math.round(p.riseAz) + "°) → Sets " + dir16(p.setAz) + " (" + Math.round(p.setAz) + "°) · Sun " + p.maxSunEl.toFixed(1) + "°" + eclipseNote +
          "</div>" +
          '<div class="pass-actions">' +
            '<button class="btn ' + (isSel ? "gold" : "") + '" data-select-pass="' + idx + '">Show Path on Sky Map</button>' +
            '<button class="btn muted" data-preview-pass="' + idx + '">▶ Preview Pass</button>' +
          "</div>" +
        "</div>";
    });
    container.innerHTML = html;

    container.querySelectorAll("[data-select-pass]").forEach(b => {
      b.onclick = () => {
        selectedPassIdx = Number(b.dataset.selectPass);
        renderPassList();
        updateNextBanner();
        const p = passes[selectedPassIdx];
        if (!sensorActive && p) { camAz = p.riseAz; camEl = Math.max(12, Math.min(40, p.maxEl * 0.5)); }
        closeSheet("sheetPasses");
        showToast("Path loaded on Sky Map");
      };
    });
    container.querySelectorAll("[data-preview-pass]").forEach(b => {
      b.onclick = () => {
        selectedPassIdx = Number(b.dataset.previewPass);
        renderPassList();
        updateNextBanner();
        startPreview(passes[selectedPassIdx]);
        closeSheet("sheetPasses");
      };
    });
  }

  function startPreview(p) {
    if (!p) return;
    previewMode = true;
    previewPlaying = true;
    previewStartMs = p.riseMs - 20000;
    previewEndMs = p.setMs + 20000;
    previewCurrentMs = p.riseMs;
    document.getElementById("previewBar").classList.add("show");
    document.getElementById("btnPlayPreview").textContent = "⏸ Pause";
    if (!sensorActive) { camAz = p.riseAz; camEl = 16; }
    showToast("Previewing pass — drag or aim phone to follow Starship");
  }
  function exitPreview() {
    previewMode = false;
    previewPlaying = false;
    document.getElementById("previewBar").classList.remove("show");
  }

  const canvas = document.getElementById("skyCanvas");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function azElToVec(azDeg, elDeg) {
    const az = azDeg * D2R, el = elDeg * D2R;
    const ce = Math.cos(el);
    return [ce * Math.sin(az), ce * Math.cos(az), Math.sin(el)];
  }
  function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function dot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
  function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }

  function makeCamera(azDeg, elDeg) {
    const f = azElToVec(azDeg, clamp(elDeg, -89.5, 89.5));
    let r = cross(f, [0, 0, 1]);
    if (Math.hypot(r[0], r[1], r[2]) < 1e-4) r = [1, 0, 0];
    r = norm(r);
    const u = norm(cross(r, f));
    return { f, r, u };
  }

  function project(cam, azDeg, elDeg) {
    const p = azElToVec(azDeg, elDeg);
    const z = dot(p, cam.f);
    const x = dot(p, cam.r);
    const y = dot(p, cam.u);
    const ang = Math.acos(clamp(z, -1, 1));
    const horiz = Math.hypot(x, y);
    const radPx = (ang / (34 * D2R)) * (Math.min(W, H) * 0.5);
    const sx = W * 0.5 + (horiz > 1e-6 ? (x / horiz) * radPx : 0);
    const sy = H * 0.5 - (horiz > 1e-6 ? (y / horiz) * radPx : 0);
    return { x: sx, y: sy, z, angDeg: ang * R2D };
  }

  function isRedMode() { return document.body.classList.contains("night-red"); }

  function drawSky(nowMs) {
    const red = isRedMode();
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (red) {
      bgGrad.addColorStop(0, "#0b0102");
      bgGrad.addColorStop(1, "#180305");
    } else {
      bgGrad.addColorStop(0, "#030714");
      bgGrad.addColorStop(0.65, "#071026");
      bgGrad.addColorStop(1, "#0b1830");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const activeAz = sensorActive && hasSensorReading ? norm360(smoothAz + calOffsetDeg) : norm360(camAz);
    const activeEl = sensorActive && hasSensorReading ? clamp(smoothEl, -45, 89) : clamp(camEl, -45, 89);
    const cam = makeCamera(activeAz, activeEl);

    for (let el = 0; el <= 75; el += 15) {
      ctx.beginPath();
      let started = false;
      for (let az = 0; az <= 360; az += 4) {
        const pt = project(cam, az, el);
        if (pt.angDeg < 105) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
        } else started = false;
      }
      if (el === 0) {
        ctx.strokeStyle = red ? "rgba(255,90,90,0.65)" : "rgba(76,195,255,0.55)";
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = red ? "rgba(255,60,60,0.13)" : "rgba(120,175,255,0.13)";
        ctx.lineWidth = 1;
      }
      ctx.stroke();
    }

    ctx.strokeStyle = red ? "rgba(255,60,60,0.11)" : "rgba(120,175,255,0.11)";
    ctx.lineWidth = 1;
    for (let az = 0; az < 360; az += 30) {
      ctx.beginPath();
      let started = false;
      for (let el = 0; el <= 90; el += 4) {
        const pt = project(cam, az, el);
        if (pt.angDeg < 105) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
        } else started = false;
      }
      ctx.stroke();
    }

    const cardinals = [[0,"N"],[45,"NE"],[90,"E"],[135,"SE"],[180,"S"],[225,"SW"],[270,"W"],[315,"NW"]];
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const pair of cardinals) {
      const az = pair[0], lbl = pair[1];
      const pt = project(cam, az, 0);
      if (pt.angDeg < 90) {
        const isMain = lbl.length === 1;
        ctx.font = isMain ? "700 15px -apple-system,sans-serif" : "600 12px -apple-system,sans-serif";
        ctx.fillStyle = isMain
          ? (red ? "#ff6666" : "#4cc3ff")
          : (red ? "rgba(255,100,100,0.75)" : "rgba(142,190,255,0.8)");
        ctx.fillText(lbl, pt.x, pt.y + 14);
      }
    }
    const zPt = project(cam, 0, 90);
    if (zPt.angDeg < 90) {
      ctx.font = "600 11px -apple-system,sans-serif";
      ctx.fillStyle = red ? "rgba(255,90,90,0.5)" : "rgba(142,190,255,0.5)";
      ctx.fillText("ZENITH +90°", zPt.x, zPt.y - 10);
      ctx.beginPath(); ctx.arc(zPt.x, zPt.y, 3, 0, Math.PI * 2); ctx.stroke();
    }

    const gmst = sat.gstime(new Date(nowMs));
    ctx.textAlign = "left";
    for (const star of BRIGHT_STARS) {
      const pos = raDecToAzEl(star[1], star[2], gmst);
      if (pos.el < 0) continue;
      const pt = project(cam, pos.az, pos.el);
      if (pt.angDeg > 85) continue;
      const r = clamp(2.9 - star[3] * 0.65, 1.1, 3.6);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = red ? "rgba(255,120,120,0.85)" : "rgba(232,244,255,0.9)";
      ctx.fill();
      if (star[3] < 1.35) {
        ctx.font = "500 10.5px -apple-system,sans-serif";
        ctx.fillStyle = red ? "rgba(255,110,110,0.55)" : "rgba(180,210,255,0.55)";
        ctx.fillText(star[0], pt.x + r + 4, pt.y + 1);
      }
    }

    const selPass = (selectedPassIdx >= 0 && passes[selectedPassIdx]) ? passes[selectedPassIdx] : null;
    if (selPass && selPass.points.length > 1) {
      for (let i = 1; i < selPass.points.length; i++) {
        const a = selPass.points[i - 1], b = selPass.points[i];
        const pa = project(cam, a.az, a.el);
        const pb = project(cam, b.az, b.el);
        if (pa.angDeg > 98 || pb.angDeg > 98) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        if (a.sunlit && selPass.maxSunEl <= 0) {
          ctx.setLineDash([]);
          ctx.strokeStyle = red ? "#ff7a45" : "#ffc84a";
          ctx.lineWidth = 3.2;
        } else if (selPass.maxSunEl > 0) {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = red ? "rgba(255,90,90,0.5)" : "rgba(76,195,255,0.55)";
          ctx.lineWidth = 2;
        } else {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = red ? "rgba(180,60,60,0.65)" : "rgba(139,123,255,0.75)";
          ctx.lineWidth = 2.2;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      const markers = [
        { pt: selPass.points[0], label: "RISE " + fmtCATShort(selPass.riseMs), color: red ? "#ff7a45" : "#3ee68a" },
        { pt: { az: selPass.maxAz, el: selPass.maxEl }, label: "MAX " + selPass.maxEl.toFixed(0) + "° · " + fmtCATShort(selPass.maxMs), color: red ? "#ff6666" : "#4cc3ff" },
        { pt: selPass.points[selPass.points.length - 1], label: "SET " + fmtCATShort(selPass.setMs), color: red ? "#b05555" : "#8ea6cc" }
      ];
      for (let i = 1; i < selPass.points.length; i++) {
        if (selPass.points[i - 1].sunlit && !selPass.points[i].sunlit && selPass.maxSunEl <= 0) {
          markers.push({
            pt: selPass.points[i],
            label: "ECLIPSE " + fmtCAT(selPass.points[i].t).slice(0, 5),
            color: red ? "#ff5555" : "#ffc84a"
          });
          break;
        }
      }
      ctx.font = "700 10.5px -apple-system,sans-serif";
      ctx.textAlign = "center";
      for (const m of markers) {
        const p = project(cam, m.pt.az, m.pt.el);
        if (p.angDeg < 88) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = m.color;
          ctx.fill();
          ctx.fillStyle = m.color;
          ctx.fillText(m.label, p.x, p.y - 11);
        }
      }
    }

    const st = getSatState(nowMs);
    updateTelemetry(st, nowMs);

    let guideAz = st ? st.az : 305;
    let guideEl = st ? st.el : 10;
    let guideLabel = "STARSHIP F16";
    let guidingToRise = false;
    if (st && st.el < 0 && selPass && !previewMode) {
      guideAz = selPass.riseAz;
      guideEl = Math.min(15, selPass.maxEl);
      guideLabel = "RISE " + fmtCATShort(selPass.riseMs) + " CAT";
      guidingToRise = true;
    }

    const tPt = project(cam, guideAz, guideEl);
    const margin = 52;
    const onScreen = tPt.z > 0 && tPt.x > margin && tPt.x < W - margin && tPt.y > 118 && tPt.y < H - 148;

    const targetColor = guidingToRise
      ? (red ? "#ff7a45" : "#3ee68a")
      : (st && st.sunlit ? (red ? "#ff7a45" : "#ffc84a") : (red ? "#ff4d4d" : "#b8adff"));

    if (onScreen) {
      const pulse = 13 + Math.sin(performance.now() * 0.006) * 4;
      ctx.beginPath();
      ctx.arc(tPt.x, tPt.y, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tPt.x, tPt.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = targetColor;
      ctx.fill();

      ctx.font = "700 12px -apple-system,sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = targetColor;
      ctx.fillText(guideLabel, tPt.x, tPt.y - pulse - 8);
      if (st && !guidingToRise) {
        ctx.font = "600 10.5px -apple-system,sans-serif";
        ctx.fillStyle = red ? "#ffb8b8" : "#eaf2ff";
        ctx.fillText(dir16(st.az) + " " + Math.round(st.az) + "° · El " + st.el.toFixed(1) + "°", tPt.x, tPt.y + pulse + 13);
      }
    } else {
      const cx = W * 0.5, cy = H * 0.5;
      const dx = tPt.x - cx, dy = tPt.y - cy;
      const ang = Math.atan2(dy, dx);
      const padX = W * 0.5 - 38;
      const padYTop = cy - 130;
      const padYBot = H - cy - 165;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      let s = 1e9;
      if (Math.abs(ca) > 1e-4) s = Math.min(s, padX / Math.abs(ca));
      if (sa < -1e-4) s = Math.min(s, padYTop / Math.abs(sa));
      if (sa > 1e-4) s = Math.min(s, padYBot / Math.abs(sa));
      const ax = cx + ca * s;
      const ay = cy + sa * s;

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fillStyle = targetColor;
      ctx.fill();
      ctx.restore();

      ctx.font = "700 11.5px -apple-system,sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = targetColor;
      const distDeg = Math.round(tPt.angDeg);
      ctx.fillText(guideLabel + " · " + distDeg + "°", clamp(ax, 76, W - 76), ay + (sa > 0 ? -18 : 22));
    }

    const cx = W * 0.5, cy = H * 0.5;
    ctx.strokeStyle = red ? "rgba(255,100,100,0.45)" : "rgba(234,242,255,0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 12, cy);
    ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 26, cy);
    ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 12);
    ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 26);
    ctx.stroke();

    ctx.font = "600 11px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = red ? "rgba(255,150,150,0.75)" : "rgba(180,210,255,0.75)";
    ctx.fillText(
      "AIM " + dir16(activeAz) + " " + Math.round(activeAz) + "° · EL " + (activeEl >= 0 ? "+" : "") + Math.round(activeEl) + "°" +
      (sensorActive ? " · COMPASS" : " · DRAG"),
      cx, cy + 36
    );
  }

  function updateTelemetry(st, nowMs) {
    document.getElementById("clockCAT").textContent = fmtCAT(nowMs) + " CAT";
    if (!st) return;
    document.getElementById("telAz").textContent = Math.round(st.az) + "° " + dir16(st.az);
    document.getElementById("telEl").textContent = (st.el >= 0 ? "+" : "") + st.el.toFixed(1) + "°";
    document.getElementById("telRange").textContent = Math.round(st.rangeKm) + " km";
    document.getElementById("telAlt").textContent = Math.round(st.altKm) + " km";

    const badge = document.getElementById("telBadge");
    const dotEl = document.getElementById("statusDot");
    if (st.el < 0) {
      badge.className = "badge below";
      badge.textContent = "Below Horizon";
      dotEl.style.background = "var(--muted)";
      dotEl.style.boxShadow = "none";
    } else if (st.sunEl > 0) {
      badge.className = "badge day";
      badge.textContent = "Above · Daylight";
      dotEl.style.background = "var(--accent)";
      dotEl.style.boxShadow = "0 0 8px var(--accent)";
    } else if (st.sunlit) {
      badge.className = "badge sunlit";
      badge.textContent = "★ Sunlit · Visible!";
      dotEl.style.background = "var(--gold)";
      dotEl.style.boxShadow = "0 0 12px var(--gold)";
    } else {
      badge.className = "badge shadow";
      badge.textContent = "Above · In Shadow";
      dotEl.style.background = "var(--shadow-track)";
      dotEl.style.boxShadow = "0 0 8px var(--shadow-track)";
    }
  }

  function tick(ts) {
    const dt = (ts - lastFrameMs) / 1000;
    lastFrameMs = ts;
    if (previewMode) {
      if (previewPlaying) {
        previewCurrentMs += dt * 15000;
        if (previewCurrentMs > previewEndMs) previewCurrentMs = previewStartMs;
      }
      const frac = clamp((previewCurrentMs - previewStartMs) / (previewEndMs - previewStartMs), 0, 1);
      document.getElementById("previewSlider").value = String(Math.round(frac * 1000));
      document.getElementById("previewTimeLabel").textContent = fmtCAT(previewCurrentMs) + " CAT";
      drawSky(previewCurrentMs);
    } else {
      drawSky(Date.now());
    }
    requestAnimationFrame(tick);
  }

  function handleOrientation(e) {
    if (!sensorActive) return;
    if (e.beta == null || e.gamma == null) return;

    let alphaDeg = e.alpha || 0;
    if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
      alphaDeg = norm360(360 - e.webkitCompassHeading);
    }
    const a = alphaDeg * D2R;
    const b = e.beta * D2R;
    const g = e.gamma * D2R;

    const cA = Math.cos(a), sA = Math.sin(a);
    const cB = Math.cos(b), sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);

    const vx = -(cA * sG + sA * sB * cG);
    const vy = -(sA * sG - cA * sB * cG);
    const vz = -(cB * cG);

    const az = norm360(Math.atan2(vx, vy) * R2D);
    const el = Math.asin(clamp(vz, -1, 1)) * R2D;

    if (!hasSensorReading) {
      smoothAz = az; smoothEl = el; hasSensorReading = true;
    } else {
      const dAz = ((az - smoothAz + 540) % 360) - 180;
      smoothAz = norm360(smoothAz + dAz * 0.22);
      smoothEl = smoothEl + (el - smoothEl) * 0.22;
    }
  }

  async function toggleSensor() {
    const btn = document.getElementById("btnSensor");
    const lbl = document.getElementById("sensorBtnLabel");
    if (sensorActive) {
      sensorActive = false;
      hasSensorReading = false;
      window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
      window.removeEventListener("deviceorientation", handleOrientation, true);
      btn.classList.remove("sensor-on");
      btn.classList.add("primary");
      lbl.textContent = "Aim Phone";
      showToast("Manual drag mode");
      return;
    }

    if (typeof DeviceOrientationEvent === "undefined") {
      showToast("No compass sensor on this device — drag the sky instead");
      return;
    }
    try {
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        const resp = await DeviceOrientationEvent.requestPermission();
        if (resp !== "granted") {
          showToast("Compass permission denied — use touch drag instead");
          return;
        }
      }
      sensorActive = true;
      hasSensorReading = false;
      if ("ondeviceorientationabsolute" in window) {
        window.addEventListener("deviceorientationabsolute", handleOrientation, true);
      } else {
        window.addEventListener("deviceorientation", handleOrientation, true);
      }
      btn.classList.remove("primary");
      btn.classList.add("sensor-on");
      lbl.textContent = "Compass ON";
      showToast("Hold phone up to the sky! Tap again for manual drag.");
      setTimeout(() => {
        if (sensorActive && !hasSensorReading) {
          showToast("Waiting for phone compass… (drag works too)");
        }
      }, 2200);
    } catch (err) {
      showToast("Compass error: " + err.message);
    }
  }

  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", e => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    if (sensorActive && hasSensorReading) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    camAz = norm360(camAz - dx * 0.22);
    camEl = clamp(camEl + dy * 0.22, -35, 89);
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("pointercancel", () => { dragging = false; });

  function openSheet(id) { document.getElementById(id).classList.add("open"); }
  function closeSheet(id) { document.getElementById(id).classList.remove("open"); }
  document.querySelectorAll("[data-close]").forEach(b => {
    b.onclick = () => closeSheet(b.dataset.close);
  });
  document.querySelectorAll(".sheet-backdrop").forEach(bd => {
    bd.addEventListener("click", e => { if (e.target === bd) bd.classList.remove("open"); });
  });

  document.getElementById("btnSensor").onclick = toggleSensor;
  document.getElementById("btnPasses").onclick = () => openSheet("sheetPasses");
  document.getElementById("btnData").onclick = () => openSheet("sheetData");
  document.getElementById("btnRedMode").onclick = () => {
    document.body.classList.toggle("night-red");
    document.getElementById("btnRedMode").classList.toggle("active");
  };
  document.getElementById("btnCenterTarget").onclick = () => {
    const st = getSatState(previewMode ? previewCurrentMs : Date.now());
    const selPass = selectedPassIdx >= 0 ? passes[selectedPassIdx] : null;
    if (sensorActive && hasSensorReading) {
      showToast("Follow the arrow on screen to aim your phone!");
      return;
    }
    if (st && st.el >= 0) {
      camAz = st.az; camEl = Math.max(5, st.el);
      showToast("Centered on Starship Flight 16");
    } else if (selPass) {
      camAz = selPass.riseAz; camEl = 16;
      showToast("Aimed at next pass rise point (" + dir16(selPass.riseAz) + ")");
    }
  };
  document.getElementById("btnQuickPreview").onclick = () => {
    if (selectedPassIdx >= 0 && passes[selectedPassIdx]) startPreview(passes[selectedPassIdx]);
  };
  document.getElementById("btnExitPreview").onclick = exitPreview;
  document.getElementById("btnPlayPreview").onclick = () => {
    previewPlaying = !previewPlaying;
    document.getElementById("btnPlayPreview").textContent = previewPlaying ? "⏸ Pause" : "▶ Play";
  };
  document.getElementById("previewSlider").oninput = e => {
    previewPlaying = false;
    document.getElementById("btnPlayPreview").textContent = "▶ Play";
    const frac = Number(e.target.value) / 1000;
    previewCurrentMs = previewStartMs + frac * (previewEndMs - previewStartMs);
  };

  document.getElementById("btnUseGps").onclick = () => {
    if (!navigator.geolocation) { showToast("Geolocation not supported"); return; }
    showToast("Getting phone GPS…");
    navigator.geolocation.getCurrentPosition(pos => {
      obs = {
        name: "My Phone GPS",
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        altKm: (pos.coords.altitude || 1051) / 1000,
        isGps: true
      };
      saveJson("ss16_obs", obs);
      updateObsUI();
      computePasses();
      showToast("GPS locked: " + obs.lat.toFixed(4) + "°, " + obs.lon.toFixed(4) + "°");
    }, err => {
      showToast("GPS error: " + err.message);
    }, { enableHighAccuracy: true, timeout: 12000 });
  };
  document.getElementById("btnResetCamp").onclick = () => {
    obs = Object.assign({}, DEFAULT_OBS);
    saveJson("ss16_obs", obs);
    updateObsUI();
    computePasses();
    showToast("Reset to Okacuito River Camp");
  };

  const calSlider = document.getElementById("calSlider");
  const calVal = document.getElementById("calVal");
  calSlider.value = String(calOffsetDeg);
  calVal.textContent = (calOffsetDeg >= 0 ? "+" : "") + calOffsetDeg + "°";
  calSlider.oninput = () => {
    calOffsetDeg = Number(calSlider.value);
    calVal.textContent = (calOffsetDeg >= 0 ? "+" : "") + calOffsetDeg + "°";
    localStorage.setItem("ss16_cal", String(calOffsetDeg));
  };
  document.getElementById("btnCalReset").onclick = () => {
    calOffsetDeg = 0; calSlider.value = "0"; calVal.textContent = "0°";
    localStorage.setItem("ss16_cal", "0");
  };

  document.getElementById("btnFetchCelesTrak").onclick = async () => {
    const btn = document.getElementById("btnFetchCelesTrak");
    btn.disabled = true; btn.textContent = "Fetching…";
    try {
      const urls = [
        { url: "https://celestrak.org/NORAD/elements/gp.php?INTDES=2026-292&FORMAT=tle", label: "CelesTrak GP (2026-292)" },
        { url: "https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink-g31-3&FORMAT=tle", label: "CelesTrak SupGP (SpaceX state vector, 2026-292B)" }
      ];
      let loaded = false;
      for (const u of urls) {
        try {
          const r = await fetch(u.url, { cache: "no-store" });
          if (!r.ok) continue;
          const txt = (await r.text()).trim();
          const lines = txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
          let best = null;
          for (let i = 0; i < lines.length - 1; i++) {
            if (lines[i].startsWith("1 ") && lines[i + 1].startsWith("2 ")) {
              const nm = (i > 0 && !lines[i - 1].startsWith("1 ") && !lines[i - 1].startsWith("2 ")) ? lines[i - 1] : "2026-292";
              if (!best || /STARSHIP|OBJECT A\b/i.test(nm)) {
                best = { name: nm, line1: lines[i], line2: lines[i + 1] };
              }
            }
          }
          if (best) {
            tle = {
              name: best.name, line1: best.line1, line2: best.line2,
              source: u.label,
              sourceUrl: u.url,
              fetchedAt: new Date().toISOString(),
              note: u.label.indexOf("SupGP") >= 0 ? DEFAULT_TLE.note : "Live USSPACECOM GP element set for launch 2026-292."
            };
            saveJson("ss16_tle", tle);
            initSatrec();
            showToast("Updated from " + u.label);
            loaded = true;
            break;
          }
        } catch {}
      }
      if (!loaded) showToast("Could not reach CelesTrak right now — using current TLE");
    } finally {
      btn.disabled = false; btn.textContent = "↻ Refresh from CelesTrak";
    }
  };

  document.getElementById("btnResetTle").onclick = () => {
    tle = Object.assign({}, DEFAULT_TLE);
    saveJson("ss16_tle", tle);
    initSatrec();
    showToast("Restored bundled SpaceX/CelesTrak TLE");
  };

  document.getElementById("btnApplyTle").onclick = () => {
    const errEl = document.getElementById("tleError");
    errEl.textContent = "";
    const raw = document.getElementById("tleTextarea").value.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    let name = "Custom Starship TLE", l1 = "", l2 = "";
    for (let i = 0; i < raw.length - 1; i++) {
      if (raw[i].startsWith("1 ") && raw[i + 1].startsWith("2 ")) {
        l1 = raw[i]; l2 = raw[i + 1];
        if (i > 0 && !raw[i - 1].startsWith("1 ") && !raw[i - 1].startsWith("2 ")) name = raw[i - 1];
        break;
      }
    }
    if (!l1 || !l2) { errEl.textContent = "Paste valid Line 1 ('1 ...') and Line 2 ('2 ...')."; return; }
    const testRec = sat.twoline2satrec(l1, l2);
    if (!testRec || testRec.error) { errEl.textContent = "SGP4 rejected TLE (check formatting)."; return; }
    tle = { name: name, line1: l1, line2: l2, source: "User pasted TLE", sourceUrl: "", fetchedAt: new Date().toISOString(), note: "" };
    saveJson("ss16_tle", tle);
    initSatrec();
    showToast("Applied custom TLE");
  };

  function renderQR() {
    const shareUrl = location.protocol.startsWith("http") ? location.href.split("#")[0] : PUBLIC_URL;
    document.getElementById("shareUrlText").textContent = shareUrl;
    const qr = window.qrcode(0, "M");
    qr.addData(shareUrl);
    qr.make();
    const n = qr.getModuleCount();
    const c = document.createElement("canvas");
    const cell = 7, pad = 2;
    c.width = c.height = (n + pad * 2) * cell;
    const qctx = c.getContext("2d");
    qctx.fillStyle = "#ffffff";
    qctx.fillRect(0, 0, c.width, c.height);
    qctx.fillStyle = "#050914";
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (qr.isDark(r, col)) qctx.fillRect((col + pad) * cell, (r + pad) * cell, cell, cell);
      }
    }
    const wrap = document.getElementById("qrContainer");
    wrap.innerHTML = "";
    wrap.appendChild(c);
  }
  document.getElementById("btnShare").onclick = () => { renderQR(); openSheet("sheetShare"); };
  document.getElementById("btnNativeShare").onclick = async () => {
    const shareUrl = document.getElementById("shareUrlText").textContent;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Starship Flight 16 Sky Guide — Okacuito",
          text: "Aim your phone at the night sky to track Starship Flight 16 (Ship 43) passing over Okacuito River Camp, Namibia!",
          url: shareUrl
        });
        return;
      } catch {}
    }
    try { await navigator.clipboard.writeText(shareUrl); showToast("Link copied to clipboard!"); }
    catch { showToast("Copy the URL shown above"); }
  };
  document.getElementById("btnCopyUrl").onclick = async () => {
    const shareUrl = document.getElementById("shareUrlText").textContent;
    try { await navigator.clipboard.writeText(shareUrl); showToast("Link copied!"); }
    catch { showToast("Copy the URL shown above"); }
  };

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  updateObsUI();
  initSatrec();
  requestAnimationFrame(tick);
})();
