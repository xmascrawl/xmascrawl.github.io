// =====================================================================
//  🎄 Christmas Village map layer
//  An illustrated version of the real area around the crawl (Riverdale /
//  Kingsbridge / Marble Hill / Inwood): rivers, parks and main roads drawn
//  in the right places, decorated with snowy houses, trees and lights.
//  Shapes are hand-traced approximations, so use "Street map" or the
//  Directions buttons for turn-by-turn accuracy.
// =====================================================================
window.buildVillage = function (map, routePts) {
  const group = L.layerGroup();
  const pane = (name, z) => { const p = map.getPane(name) || map.createPane(name); p.style.zIndex = z; return name; };
  const BASE = pane("villageBase", 210);
  const ROADS = pane("villageRoads", 220);
  const DECO = pane("villageDeco", 390);
  const LABELS = pane("villageLabels", 395);

  // ---------- geometry helpers (metres, local flat projection) ----------
  const LAT0 = 40.88, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110540;
  const toXY = ([lat, lng]) => [lng * KX, lat * KY];
  const toLL = ([x, y]) => [y / KY, x / KX];
  function buffer(line, w) {
    const P = line.map(toXY), L1 = [], R = [];
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      L1.push(toLL([p[0] - dy * w / 2, p[1] + dx * w / 2]));
      R.push(toLL([p[0] + dy * w / 2, p[1] - dx * w / 2]));
    });
    return L1.concat(R.reverse());
  }
  function inPoly(pt, poly) {
    const [y, x] = pt; let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [yi, xi] = poly[i], [yj, xj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function distToLine(pt, line) {
    const p = toXY(pt); let best = Infinity;
    for (let i = 0; i < line.length - 1; i++) {
      const a = toXY(line[i]), b = toXY(line[i + 1]);
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
    }
    return best;
  }
  const angleOf = (a, b) => {
    const [x1, y1] = toXY(a), [x2, y2] = toXY(b);
    let deg = (Math.atan2(-(y2 - y1), x2 - x1) * 180) / Math.PI;
    if (deg > 90) deg -= 180; if (deg < -90) deg += 180;
    return deg;
  };
  let seed = 1223;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- the real area (approximate) ----------
  const BOX = { s: 40.856, n: 40.914, w: -73.972, e: -73.862 };

  const hudson = [
    [40.856, -73.9345], [40.866, -73.9335], [40.872, -73.9325], [40.8765, -73.9300], [40.8790, -73.9262],
    [40.8812, -73.9225], [40.8860, -73.9192], [40.8920, -73.9162], [40.9000, -73.9135], [40.9140, -73.9110],
    [40.9140, -73.9270], [40.9050, -73.9285], [40.8920, -73.9335], [40.8800, -73.9400], [40.8700, -73.9450], [40.856, -73.9485],
  ];
  const palisades = [[40.856, -73.9485], [40.8700, -73.9450], [40.8800, -73.9400], [40.8920, -73.9335], [40.9050, -73.9285], [40.9140, -73.9270], [40.914, -73.972], [40.856, -73.972]];
  const harlemLine = [
    [40.8792, -73.9275], [40.8780, -73.9215], [40.8768, -73.9170], [40.8750, -73.9135], [40.8733, -73.9110],
    [40.8712, -73.9093], [40.8682, -73.9098], [40.8650, -73.9118], [40.8615, -73.9145], [40.8580, -73.9172], [40.8550, -73.9195],
  ];
  const harlem = buffer(harlemLine, 125);
  const vcPark = [
    [40.8890, -73.8962], [40.9040, -73.8958], [40.9140, -73.8955], [40.9140, -73.8700], [40.9040, -73.8648],
    [40.8935, -73.8690], [40.8870, -73.8820], [40.8868, -73.8915],
  ];
  const vcLake = [[40.8948, -73.8905], [40.8985, -73.8892], [40.9005, -73.8880], [40.8990, -73.8868], [40.8955, -73.8880], [40.8940, -73.8895]];
  const inwoodPark = [
    [40.8650, -73.9318], [40.8725, -73.9315], [40.8770, -73.9272], [40.8781, -73.9222], [40.8748, -73.9207],
    [40.8705, -73.9236], [40.8666, -73.9268], [40.8652, -73.9292],
  ];
  const waters = [hudson, harlem, vcLake];
  const parks = [vcPark, inwoodPark];

  const roads = [
    { name: "Broadway", cls: "st main", pts: [[40.8620, -73.9300], [40.8671, -73.9225], [40.8677, -73.9207], [40.8693, -73.9173], [40.8722, -73.9128], [40.8745, -73.9100], [40.8785, -73.9050], [40.8807, -73.9026], [40.8851, -73.9002], [40.8897, -73.8986], [40.8942, -73.8967], [40.9140, -73.8962]], label: 0.62 },
    { name: "Henry Hudson Pkwy", cls: "hwy", pts: [[40.8600, -73.9330], [40.8700, -73.9290], [40.8778, -73.9220], [40.8835, -73.9150], [40.8895, -73.9108], [40.8990, -73.9062], [40.9140, -73.9010]], label: 0.55 },
    { name: "Major Deegan Expy", cls: "hwy", pts: [[40.8560, -73.9150], [40.8640, -73.9100], [40.8700, -73.9065], [40.8765, -73.9012], [40.8830, -73.8958], [40.8900, -73.8888], [40.9000, -73.8842], [40.9140, -73.8812]], label: 0.3 },
    { name: "Riverdale Ave", cls: "st", pts: [[40.8790, -73.9115], [40.8840, -73.9095], [40.8900, -73.9072], [40.8990, -73.9048], [40.9140, -73.9030]], label: 0.5 },
    { name: "W 231st St", cls: "st", pts: [[40.8812, -73.9105], [40.8790, -73.9046], [40.8775, -73.8995], [40.8760, -73.8940]], label: 0.75 },
    { name: "W 238th St", cls: "st", pts: [[40.8892, -73.9098], [40.8874, -73.9050], [40.8846, -73.9005], [40.8835, -73.8965]], label: 0.3 },
    { name: "W 242nd St", cls: "st", pts: [[40.8935, -73.9070], [40.8912, -73.9028], [40.8893, -73.8986]], label: 0.4 },
    { name: "Kingsbridge Ave", cls: "st", pts: [[40.8770, -73.9065], [40.8820, -73.9040], [40.8880, -73.9022]], label: -1 },
    { name: "W 225th St", cls: "st", pts: [[40.8762, -73.9140], [40.8752, -73.9105], [40.8742, -73.9060], [40.8735, -73.9010]], label: -1 },
    { name: "W 207th St", cls: "st", pts: [[40.8665, -73.9240], [40.8655, -73.9195], [40.8640, -73.9160], [40.8625, -73.9128]], label: 0.6 },
    { name: "Seaman Ave", cls: "st", pts: [[40.8650, -73.9275], [40.8700, -73.9228], [40.8735, -73.9210]], label: -1 },
    { name: "Bailey Ave", cls: "st", pts: [[40.8700, -73.9040], [40.8760, -73.8990], [40.8830, -73.8935]], label: -1 },
    { name: "Dyckman St", cls: "st", pts: [[40.8665, -73.9310], [40.8640, -73.9265], [40.8615, -73.9225], [40.8590, -73.9190]], label: 0.5 },
  ];

  // ---------- draw base: water, parks, roads ----------
  L.polygon(palisades, { pane: BASE, stroke: false, fillColor: "#dfeee2", fillOpacity: 1, interactive: false, className: "v-park" }).addTo(group);
  parks.forEach((p) => L.polygon(p, { pane: BASE, color: "#bcd8c2", weight: 2, fillColor: "#e3f1e6", fillOpacity: 1, interactive: false, className: "v-park" }).addTo(group));
  waters.forEach((w) => L.polygon(w, { pane: BASE, color: "#8fc3e3", weight: 2, fillColor: "#bfe2f6", fillOpacity: 1, interactive: false, className: "v-water" }).addTo(group));

  roads.forEach((r) => {
    const hwy = r.cls.includes("hwy"), main = r.cls.includes("main");
    L.polyline(r.pts, { pane: ROADS, color: hwy ? "#d79b3c" : "#c9d3dd", weight: hwy ? 10 : main ? 9 : 7, lineCap: "round", lineJoin: "round", interactive: false }).addTo(group);
    L.polyline(r.pts, { pane: ROADS, color: hwy ? "#f7cf74" : "#ffffff", weight: hwy ? 7 : main ? 6 : 4.5, lineCap: "round", lineJoin: "round", interactive: false }).addTo(group);
  });
  // Broadway Bridge + Henry Hudson Bridge decks
  [[[40.8752, -73.9093], [40.8726, -73.9128]], [[40.8802, -73.9200], [40.8758, -73.9240]]].forEach((b) =>
    L.polyline(b, { pane: ROADS, color: "#7b5a3a", weight: 13, lineCap: "butt", interactive: false, className: "v-bridge" }).addTo(group));

  // ---------- decorations ----------
  const houseColors = ["#c8312f", "#2f7d4f", "#f2e2c4", "#3a6ea5", "#e6a23c", "#8e3b5e", "#f7f3ea"];
  const houseSvg = (c, lit) => `<svg viewBox="0 0 24 24" width="100%" height="100%"><rect x="5" y="11" width="14" height="10" rx="1" fill="${c}" stroke="#0003" stroke-width=".6"/><path d="M2.6 12.2 12 4 21.4 12.2" fill="#fff" stroke="#9fb3c3" stroke-width="1.1" stroke-linejoin="round"/><rect x="15.4" y="4.6" width="2.4" height="4.4" fill="#8b4a2b"/><rect x="15" y="4" width="3.2" height="1.3" rx=".6" fill="#fff"/><rect class="${lit ? "w flick" : "w"}" x="7.4" y="13.4" width="3" height="3" fill="#ffd86b"/><rect class="w" x="13.6" y="13.4" width="3" height="3" fill="#ffd86b"/><rect x="10.6" y="16.4" width="2.8" height="4.6" fill="#5a3218"/><circle cx="12" cy="9.4" r="1.3" fill="#1f6b3a" stroke="#c8312f" stroke-width=".5"/></svg>`;
  const treeSvg = `<svg viewBox="0 0 20 26" width="100%" height="100%"><rect x="8.8" y="20" width="2.4" height="4.5" fill="#6b3f22"/><path d="M10 1 17 10H3Z" fill="#1d5e38"/><path d="M10 6 18.5 16H1.5Z" fill="#236b40"/><path d="M10 11 19.5 21H.5Z" fill="#1d5e38"/><path d="M10 1 12.6 4.6 10 3.8 7.4 4.6Z M10 6 13.2 9.8 10 9 6.8 9.8Z M10 11 13.8 15 10 14.2 6.2 15Z" fill="#fff"/></svg>`;
  const bigTreeSvg = `<svg viewBox="0 0 40 52" width="100%" height="100%"><rect x="17" y="42" width="6" height="8" fill="#6b3f22"/><path d="M20 4 32 20H8Z M20 12 36 32H4Z M20 22 39 43H1Z" fill="#1f6b3a"/><g class="bulbs"><circle cx="14" cy="28" r="1.8" fill="#ff3b3b"/><circle cx="25" cy="24" r="1.8" fill="#ffd84a"/><circle cx="20" cy="16" r="1.8" fill="#4fb6ff"/><circle cx="10" cy="38" r="1.8" fill="#ffd84a"/><circle cx="29" cy="36" r="1.8" fill="#ff3b3b"/><circle cx="20" cy="33" r="1.8" fill="#39d36b"/></g><path d="M20 0 21.6 3.6 25.4 3.8 22.4 6.2 23.4 10 20 7.8 16.6 10 17.6 6.2 14.6 3.8 18.4 3.6Z" fill="#ffd84a" class="star"/></svg>`;
  const addDeco = (ll, html, size, cls) => L.marker(ll, {
    pane: DECO, interactive: false, keyboard: false,
    icon: L.divIcon({ className: "", html: `<div class="deco ${cls}" style="width:${size}px;height:${size}px">${html}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size * 0.85] }),
  }).addTo(group);

  const avoid = [...roads.filter((r) => r.cls !== "st" || true).map((r) => r.pts), routePts];
  const blocked = (pt, roadGap) =>
    waters.some((w) => inPoly(pt, w)) || inPoly(pt, palisades) ||
    avoid.some((l) => distToLine(pt, l) < roadGap);
  const taken = [];
  const spaced = (pt, gap) => taken.every((q) => Math.hypot(...toXY(pt).map((v, k) => v - toXY(q)[k])) > gap);
  const randIn = (b) => [b.s + rnd() * (b.n - b.s), b.w + rnd() * (b.e - b.w)];

  // houses in the neighbourhoods
  let houses = 0;
  for (let k = 0; k < 4000 && houses < 170; k++) {
    const pt = randIn({ s: 40.857, n: 40.913, w: -73.931, e: -73.866 });
    if (parks.some((p) => inPoly(pt, p)) || blocked(pt, 40) || !spaced(pt, 75)) continue;
    taken.push(pt);
    addDeco(pt, houseSvg(houseColors[Math.floor(rnd() * houseColors.length)], rnd() < 0.3), 18 + Math.round(rnd() * 6), `house d${houses % 3}`);
    houses++;
  }
  // pine forests in the parks and on the Palisades
  let trees = 0;
  for (let k = 0; k < 5000 && trees < 230; k++) {
    const pt = randIn(BOX);
    const inPark = parks.some((p) => inPoly(pt, p)) || inPoly(pt, palisades);
    if (!inPark || waters.some((w) => inPoly(pt, w)) || distToLine(pt, routePts) < 40 || !spaced(pt, 55)) continue;
    taken.push(pt);
    addDeco(pt, treeSvg, 14 + Math.round(rnd() * 10), `tree d${trees % 3}`);
    trees++;
  }
  // a few trees between the houses
  for (let k = 0, n = 0; k < 2000 && n < 50; k++) {
    const pt = randIn({ s: 40.857, n: 40.913, w: -73.931, e: -73.866 });
    if (parks.some((p) => inPoly(pt, p)) || blocked(pt, 30) || !spaced(pt, 45)) continue;
    taken.push(pt); addDeco(pt, treeSvg, 12 + Math.round(rnd() * 6), `tree d${n % 3}`); n++;
  }

  // town Christmas trees, snowmen and skaters
  [[40.8822, -73.9065], [40.8762, -73.9068], [40.8712, -73.9195], [40.8920, -73.9015]].forEach((ll) => addDeco(ll, bigTreeSvg, 40, "bigtree"));
  [[40.8955, -73.8930], [40.8710, -73.9285], [40.9060, -73.8850]].forEach((ll) => addDeco(ll, '<span class="emoji">⛄</span>', 24, "snowman"));
  [[40.8768, -73.9172], [40.8655, -73.9113], [40.8972, -73.8888]].forEach((ll, i) => addDeco(ll, '<span class="emoji">⛸️</span>', 20, `skater s${i}`));

  // ---------- labels ----------
  const label = (ll, text, cls, deg = 0) => L.marker(ll, {
    pane: LABELS, interactive: false, keyboard: false,
    icon: L.divIcon({ className: "", html: `<div class="vlabel ${cls}" style="transform:translate(-50%,-50%) rotate(${deg}deg)">${text}</div>`, iconSize: [0, 0] }),
  }).addTo(group);

  label([40.8890, -73.9255], "Hudson River", "water", -68);
  label([40.8618, -73.9160], "Harlem River", "water", 52);
  label([40.8784, -73.9195], "Spuyten Duyvil", "water small", -18);
  label([40.9010, -73.8790], "Van Cortlandt Park", "park");
  label([40.8705, -73.9282], "Inwood Hill Park", "park");
  label([40.8980, -73.9460], "Palisades", "park small");
  label([40.8960, -73.9100], "Riverdale", "hood");
  label([40.8795, -73.8990], "Kingsbridge", "hood");
  label([40.8762, -73.9118], "Marble Hill", "hood small");
  label([40.8640, -73.9230], "Inwood", "hood");
  label([40.8840, -73.9180], "Spuyten Duyvil", "hood small");
  label([40.8738, -73.9135], "Broadway Bridge", "bridge", -50);
  roads.forEach((r) => {
    if (r.label < 0) return;
    const i = Math.min(r.pts.length - 2, Math.floor(r.label * (r.pts.length - 1)));
    const a = r.pts[i], b = r.pts[i + 1];
    label([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r.name, r.cls.includes("hwy") ? "road hwy" : "road", angleOf(a, b));
  });

  // thin decorations when zoomed out so it doesn't get crowded
  const density = () => {
    const z = map.getZoom(), el = map.getContainer();
    el.classList.toggle("vz-low", z < 14.5);
    el.classList.toggle("vz-min", z < 13.75);
  };
  map.on("zoomend", density);
  density();

  return { layer: group, bounds: L.latLngBounds([[BOX.s, BOX.w], [BOX.n, BOX.e]]) };
};
