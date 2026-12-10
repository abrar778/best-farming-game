// Golden Acres — rendering. Every pixel of the game is drawn here on one
// canvas: field, crops, farmer, HUD, shop, title and day-end summary.
// main.js owns the state; this file only reads it and paints it.

import { CANVAS_W, CANVAS_H, FIELD, CROPS, CROP_ORDER, UPGRADES, UPGRADE_ORDER, SEASON_LABEL, PALETTE } from './config.js';

// ---- layout: shared with main.js for mouse hit-testing ----
const TB_Y = 724, TB_H = 80, TB_X = 24, TB_W = 78, TB_GAP = 6;
export const LAYOUT = {
  header: { x: 0, y: 0, w: CANVAS_W, h: 102 },
  dayBar: { x: 24, y: 108, w: CANVAS_W - 48, h: 14 },
  field: FIELD,
  toolbar: { x: TB_X, y: TB_Y, w: TB_W, h: TB_H, gap: TB_GAP },
  well: { x: 792, y: TB_Y, w: 84, h: TB_H },
  counts: { x: 24, y: 816, w: CANVAS_W - 48, h: 56 },
  guide: { x: 24, y: 884, w: CANVAS_W - 48, h: 118 },
  quests: { x: 24, y: 1014, w: CANVAS_W - 48, h: 216 },
  footer: { x: 0, y: 1244, w: CANVAS_W, h: 30 },
  shop: { x: 60, y: 130, w: CANVAS_W - 120, h: 1020 },
  titleStart: { x: CANVAS_W / 2 - 170, y: 1000, w: 340, h: 76 },
  summary: { x: 110, y: 290, w: CANVAS_W - 220, h: 700 },
  summaryBtn: { x: CANVAS_W / 2 - 150, y: 900, w: 300, h: 64 },
};

const TOOL_ORDER = ['hoe', 'water', 'harvest', 'seed:wheat', 'seed:carrot', 'seed:tomato', 'seed:berry', 'seed:pumpkin', 'shop'];
export function toolbarRect(i) {
  return { x: TB_X + i * (TB_W + TB_GAP), y: TB_Y, w: TB_W, h: TB_H };
}
export function toolAt(x, y) {
  for (let i = 0; i < TOOL_ORDER.length; i++) {
    const r = toolbarRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return TOOL_ORDER[i];
  }
  if (x >= LAYOUT.well.x && x <= LAYOUT.well.x + LAYOUT.well.w && y >= LAYOUT.well.y && y <= LAYOUT.well.y + LAYOUT.well.h) return 'well';
  return null;
}
export function plotAt(x, y) {
  const f = FIELD;
  if (x < f.x || y < f.y) return null;
  const cx = Math.floor((x - f.x) / (f.plotW + f.gapX));
  const cy = Math.floor((y - f.y) / (f.plotH + f.gapY));
  if (cx < 0 || cx >= f.cols || cy < 0 || cy >= f.rows) return null;
  const px = f.x + cx * (f.plotW + f.gapX);
  const py = f.y + cy * (f.plotH + f.gapY);
  if (x > px + f.plotW || y > py + f.plotH) return null;
  return { col: cx, row: cy, index: cy * f.cols + cx };
}
export function plotCenter(index) {
  const f = FIELD;
  const col = index % f.cols, row = Math.floor(index / f.cols);
  return {
    x: f.x + col * (f.plotW + f.gapX) + f.plotW / 2,
    y: f.y + row * (f.plotH + f.gapY) + f.plotH / 2,
  };
}

// ---- small drawing helpers ----
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size, color, weight = 'bold', align = 'left', font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function star(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.38;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const [r1, g1, b1] = p(c1), [r2, g2, b2] = p(c2);
  return `rgb(${Math.round(lerp(r1, r2, t))},${Math.round(lerp(g1, g2, t))},${Math.round(lerp(b1, b2, t))})`;
}

// ---- crop art ----
function drawPlant(ctx, type, stage, frac, golden, x, y, s, t) {
  const c = CROPS[type];
  const swell = 1 + 0.14 * frac; // crops visibly swell as they age within a stage
  const sc = s * swell;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  const leaf = golden ? '#e9b949' : c.leaf;
  const fruit = golden ? '#ffd94d' : c.fruit;
  const stem = golden ? '#c9a227' : c.stem;
  if (stage === 0) {
    // a tiny sprout: short stem with two leaves
    ctx.strokeStyle = stem; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -8); ctx.stroke();
    ctx.strokeStyle = leaf; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(-7, -16, -13, -20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(7, -16, 13, -20); ctx.stroke();
  } else if (stage === 1) {
    ctx.strokeStyle = stem; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -20); ctx.stroke();
    ctx.fillStyle = leaf;
    for (const [dx, dy, r] of [[-10, -12, 7], [10, -14, 7], [0, -22, 8]]) {
      ctx.beginPath(); ctx.ellipse(dx, dy, r, r * 0.6, dx * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  } else if (stage === 2) {
    ctx.strokeStyle = stem; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -28); ctx.stroke();
    ctx.fillStyle = leaf;
    for (const [dx, dy, r] of [[-14, -14, 9], [14, -16, 9], [-8, -26, 8], [9, -28, 8]]) {
      ctx.beginPath(); ctx.ellipse(dx, dy, r, r * 0.62, dx * 0.04, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = fruit;
    for (const [dx, dy] of [[-6, -20], [7, -24], [0, -32]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // ripe: full plant with the crop's fruit
    if (type === 'wheat') {
      ctx.strokeStyle = stem; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (const dx of [-12, -4, 4, 12]) {
        ctx.beginPath(); ctx.moveTo(dx, 0); ctx.quadraticCurveTo(dx + 2, -20, dx, -34); ctx.stroke();
        ctx.fillStyle = fruit;
        ctx.beginPath(); ctx.ellipse(dx, -38, 5, 10, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (type === 'pumpkin') {
      ctx.fillStyle = leaf;
      ctx.beginPath(); ctx.ellipse(-12, -8, 12, 6, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(12, -8, 12, 6, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fruit;
      ctx.beginPath(); ctx.ellipse(0, -14, 20, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b85c14'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-7, -28); ctx.quadraticCurveTo(-7, -14, -7, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -28); ctx.quadraticCurveTo(7, -14, 7, 0); ctx.stroke();
      ctx.strokeStyle = stem; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.quadraticCurveTo(4, -36, 10, -36); ctx.stroke();
    } else if (type === 'carrot') {
      ctx.fillStyle = leaf;
      for (const a of [-0.6, 0, 0.6]) {
        ctx.beginPath(); ctx.ellipse(Math.sin(a) * 10, -26, 6, 12, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = fruit;
      ctx.beginPath(); ctx.moveTo(-9, -16); ctx.lineTo(9, -16); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
    } else if (type === 'tomato') {
      ctx.strokeStyle = stem; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.stroke();
      ctx.fillStyle = leaf;
      ctx.beginPath(); ctx.ellipse(-12, -16, 10, 6, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(12, -18, 10, 6, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fruit;
      for (const [dx, dy] of [[-8, -26], [8, -30], [0, -34]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 7, 0, Math.PI * 2); ctx.fill();
      }
    } else { // berry
      ctx.strokeStyle = stem; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-10, -18, -16, -30); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -16, 16, -28); ctx.stroke();
      ctx.fillStyle = leaf;
      ctx.beginPath(); ctx.ellipse(0, -14, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fruit;
      for (const [dx, dy] of [[-16, -32], [16, -30], [-6, -26], [8, -22]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (golden) {
    // sparkles at every stage
    for (let i = 0; i < 3; i++) {
      const a = t * 2 + i * 2.1;
      star(ctx, Math.cos(a) * 22, -18 + Math.sin(a * 1.3) * 14, 5 + 2 * Math.sin(t * 3 + i), '#fff3b0');
    }
  }
  ctx.restore();
}

// ---- farmer ----
function drawFarmer(ctx, fx, fy, dir, bob) {
  ctx.save();
  ctx.translate(fx, fy + bob);
  ctx.scale(dir, 1);
  // legs
  ctx.fillStyle = '#3a5a8c';
  ctx.fillRect(-9, -2, 7, 12); ctx.fillRect(2, -2, 7, 12);
  // overalls
  ctx.fillStyle = '#4a6fa5';
  rr(ctx, -11, -22, 22, 22, 5); ctx.fill();
  // shirt arms
  ctx.fillStyle = '#c94f3d';
  ctx.fillRect(-14, -20, 6, 12); ctx.fillRect(8, -20, 6, 12);
  // head
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(0, -30, 10, 0, Math.PI * 2); ctx.fill();
  // straw hat
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.ellipse(0, -36, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -39, 9, 6, 0, Math.PI, 0); ctx.fill();
  ctx.restore();
}

// ---- crow ----
function drawCrow(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 4) * 2);
  ctx.fillStyle = '#22222e';
  ctx.beginPath(); ctx.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2); ctx.fill(); // body
  ctx.beginPath(); ctx.ellipse(-14, -6, 12, 6, -0.5, 0, Math.PI * 2); ctx.fill(); // wing
  ctx.beginPath(); ctx.arc(16, -8, 9, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillStyle = '#f2b705';
  ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(32, -7); ctx.lineTo(24, -4); ctx.closePath(); ctx.fill(); // beak
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(18, -10, 2.5, 0, Math.PI * 2); ctx.fill(); // eye
  ctx.fillStyle = '#22222e';
  ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(-30, 8); ctx.lineTo(-28, -2); ctx.closePath(); ctx.fill(); // tail
  ctx.restore();
  // "!" bubble
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x, y - 34, 14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d94f3d'; ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, '!', x, y - 33, 20, '#d94f3d', 'bold', 'center');
}

// ---- main render ----
export function render(ctx, G) {
  const t = G.time;
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  if (G.screen === 'title') { drawTitle(ctx, G); return; }

  drawSky(ctx, G);
  drawHeader(ctx, G);
  drawDayBar(ctx, G);
  drawField(ctx, G);
  drawToolbar(ctx, G);
  drawCounts(ctx, G);
  drawGuide(ctx, G);
  drawQuests(ctx, G);
  drawFooter(ctx, G);
  drawParticles(ctx, G);
  drawFloats(ctx, G);
  if (G.msg) drawBanner(ctx, G);
  if (G.shopOpen) drawShop(ctx, G);
  if (G.screen === 'summary') drawSummary(ctx, G);
  if (G.screen === 'paused') drawPaused(ctx, G);
}

function dayFrac(G) { return G.dayT; }

function drawSky(ctx, G) {
  const f = dayFrac(G);
  let sky;
  if (f < 0.68) sky = PALETTE.skyDay;
  else if (f < 0.85) sky = lerpColor(PALETTE.skyDay, PALETTE.skyDusk, (f - 0.68) / 0.17);
  else sky = lerpColor(PALETTE.skyDusk, PALETTE.skyNight, (f - 0.85) / 0.15);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // sun / moon
  if (f < 0.8) {
    const sx = 90 + f * 700, sy = 150 - Math.sin(f * Math.PI) * 60;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath(); ctx.arc(sx, sy, 38, 0, Math.PI * 2); ctx.fill();
  } else {
    const mx = 720, my = 90;
    ctx.fillStyle = '#f4ead0';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9cba6';
    ctx.beginPath(); ctx.arc(mx - 8, my - 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 8, my + 8, 4, 0, Math.PI * 2); ctx.fill();
    // stars as night falls
    const a = Math.min(1, (f - 0.8) / 0.15);
    ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 137.5) % CANVAS_W, sy = (i * 89.3) % 260;
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }
  }
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[180, 60, 1], [520, 40, 0.8], [760, 90, 0.7]]) {
    const x = ((cx + G.time * 6) % (CANVAS_W + 160)) - 80;
    ctx.beginPath(); ctx.ellipse(x, cy, 34 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 24 * s, cy + 4, 24 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // grass ground
  ctx.fillStyle = f > 0.85 ? '#4a6b3a' : PALETTE.grass;
  ctx.fillRect(0, FIELD.y - 14, CANVAS_W, CANVAS_H - FIELD.y + 14);
  ctx.fillStyle = f > 0.85 ? '#425f33' : PALETTE.grassDark;
  for (let i = 0; i < 24; i++) {
    const gx = (i * 173) % CANVAS_W, gy = FIELD.y - 8 + (i % 5) * 4;
    ctx.fillRect(gx, gy, 60, 3);
  }
}

function drawHeader(ctx, G) {
  ctx.fillStyle = 'rgba(242,223,174,0.96)';
  ctx.fillRect(0, 0, CANVAS_W, 102);
  ctx.fillStyle = PALETTE.goldDark;
  ctx.fillRect(0, 102, CANVAS_W, 3);
  text(ctx, '☀ GOLDEN ACRES', 24, 34, 30, '#6b4a1e');
  text(ctx, 'TILL · PLANT · WATER · HARVEST', 24, 66, 14, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  text(ctx, `Day ${G.day}`, CANVAS_W / 2, 34, 30, PALETTE.ink, 'bold', 'center');
  text(ctx, `${SEASON_LABEL[G.season]} · ${G.rain.active ? 'Rainy' : 'Sunny'}`, CANVAS_W / 2, 66, 16, G.rain.active ? '#3a6ea5' : '#5a9e4b', 'bold', 'center', 'Verdana, sans-serif');
  // coins
  ctx.fillStyle = '#fff6dd';
  rr(ctx, CANVAS_W - 200, 16, 176, 36, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e9b949';
  ctx.beginPath(); ctx.arc(CANVAS_W - 182, 34, 11, 0, Math.PI * 2); ctx.fill();
  text(ctx, '¢', CANVAS_W - 182, 35, 16, '#8a6410', 'bold', 'center');
  text(ctx, `${G.coins}`, CANVAS_W - 162, 35, 24, PALETTE.ink, 'bold', 'left');
  // water can
  ctx.fillStyle = '#fff6dd';
  rr(ctx, CANVAS_W - 200, 60, 176, 30, 15); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '💧', CANVAS_W - 182, 75, 16, '#3a6ea5', 'bold', 'center');
  text(ctx, `${G.water} / ${G.waterMax}`, CANVAS_W - 158, 76, 18, '#3a6ea5', 'bold', 'left');
}

function drawDayBar(ctx, G) {
  const b = LAYOUT.dayBar;
  ctx.fillStyle = 'rgba(255,246,221,0.9)';
  rr(ctx, b.x, b.y, b.w, b.h, 7); ctx.fill();
  const f = dayFrac(G);
  ctx.fillStyle = f > 0.85 ? '#5a4a8c' : (f > 0.68 ? '#e88a3a' : '#e9b949');
  rr(ctx, b.x + 2, b.y + 2, (b.w - 4) * f, b.h - 4, 5); ctx.fill();
  const mins = Math.floor(f * 24 * 60);
  const hh = String(6 + Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  text(ctx, `${hh}:${mm}`, b.x + b.w - 8, b.y + 7, 12, PALETTE.ink, 'bold', 'right', 'Verdana, sans-serif');
}

function drawField(ctx, G) {
  const f = FIELD;
  // sprinkler posts (visible when owned) at the field's top corners
  if (G.owned.sprinkler) {
    for (const [sx, sy] of [[f.x - 6, f.y - 4], [f.x + f.cols * (f.plotW + f.gapX) - 24, f.y - 4]]) {
      ctx.fillStyle = '#5d4a2e';
      ctx.fillRect(sx, sy, 6, 26);
      ctx.fillStyle = '#8a8a8a';
      ctx.beginPath(); ctx.arc(sx + 3, sy, 6, 0, Math.PI * 2); ctx.fill();
      // animated spray
      ctx.fillStyle = 'rgba(120,180,255,0.7)';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.35 + Math.sin(G.time * 3 + i) * 0.1;
        const d = 14 + ((G.time * 40 + i * 13) % 26);
        ctx.beginPath(); ctx.arc(sx + 3 + Math.cos(a) * d, sy + Math.sin(a) * d + 6, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  G.plots.forEach((p, i) => {
    const col = i % f.cols, row = Math.floor(i / f.cols);
    const x = f.x + col * (f.plotW + f.gapX);
    const y = f.y + row * (f.plotH + f.gapY);
    // plot base
    ctx.fillStyle = p.state === 'soil' ? (p.wet ? PALETTE.soilWet : PALETTE.soil) : '#6f9e4e';
    rr(ctx, x, y, f.plotW, f.plotH, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.soilEdge; ctx.lineWidth = 2; ctx.stroke();
    if (p.state === 'soil') {
      // furrows
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 3;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath(); ctx.moveTo(x + 12, y + k * 32); ctx.lineTo(x + f.plotW - 12, y + k * 32); ctx.stroke();
      }
      if (p.wet) {
        ctx.fillStyle = 'rgba(90,160,255,0.25)';
        rr(ctx, x + 4, y + 4, f.plotW - 8, f.plotH - 8, 10); ctx.fill();
      }
    } else {
      // wild grass tufts
      ctx.strokeStyle = '#5d8f3f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const [gx, gy] of [[30, 40], [70, 80], [105, 45], [55, 110]]) {
        ctx.beginPath(); ctx.moveTo(x + gx, y + gy); ctx.lineTo(x + gx - 5, y + gy - 14); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + gx, y + gy); ctx.lineTo(x + gx + 5, y + gy - 14); ctx.stroke();
      }
    }
    if (p.crop) {
      const c = p.crop;
      const stage = c.growth >= 1 ? 3 : Math.min(3, Math.floor(c.growth * 4));
      const frac = c.growth >= 1 ? 1 : (c.growth * 4) % 1;
      drawPlant(ctx, c.type, stage, frac, c.golden, x + f.plotW / 2, y + f.plotH - 34, 1.15, G.time + i);
      if (c.growth >= 1) {
        // ripe glow
        ctx.strokeStyle = c.golden ? '#ffd94d' : 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -G.time * 20;
        rr(ctx, x + 4, y + 4, f.plotW - 8, f.plotH - 8, 10); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (c.golden) {
        text(ctx, '★ GOLDEN', x + f.plotW / 2, y + 18, 12, '#ffd94d', 'bold', 'center', 'Verdana, sans-serif');
      }
    }
  });
  // farmer
  const bob = Math.sin(G.time * 8) * (G.farmer.moving ? 2 : 0);
  drawFarmer(ctx, G.farmer.px, G.farmer.py, G.farmer.dir, bob);
  // crow
  if (G.crow && G.crow.state === 'landed') {
    const c = plotCenter(G.crow.plot);
    drawCrow(ctx, c.x, c.y - 52, G.time);
    // countdown ring
    const f2 = G.crow.tLeft / 12;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(c.x, c.y - 52, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f2); ctx.stroke();
  }
  // rain drops
  if (G.rain.active) {
    ctx.strokeStyle = 'rgba(140,190,255,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const rx = (i * 97 + G.time * 300) % CANVAS_W;
      const ry = (i * 61 + G.time * 700) % 700 + 110;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 14); ctx.stroke();
    }
  }
}

function drawToolbar(ctx, G) {
  const labels = [
    ['🪓', 'Hoe', '1'], ['💧', 'Water', '2'], ['🧺', 'Harvest', '3'],
    ['🌾', 'Wheat', '4'], ['🥕', 'Carrot', '5'], ['🍅', 'Tomato', '6'],
    ['🫐', 'Berry', '7'], ['🎃', 'Pumpkin', '8'], ['🛒', 'Shop', 'B'],
  ];
  for (let i = 0; i < TOOL_ORDER.length; i++) {
    const r = toolbarRect(i);
    const key = TOOL_ORDER[i];
    const active = (key === 'hoe' && G.tool === 'hoe') || (key === 'water' && G.tool === 'water') ||
      (key === 'harvest' && G.tool === 'harvest') || (key.startsWith('seed:') && G.tool === 'seed' && G.seedSel === key.slice(5)) ||
      (key === 'shop' && G.shopOpen);
    ctx.fillStyle = active ? '#ffd94d' : PALETTE.panel;
    rr(ctx, r.x, r.y, r.w, r.h, 12); ctx.fill();
    ctx.strokeStyle = active ? PALETTE.goldDark : PALETTE.panelEdge; ctx.lineWidth = active ? 3 : 2; ctx.stroke();
    text(ctx, labels[i][0], r.x + r.w / 2, r.y + 24, 24, '#333', 'bold', 'center');
    text(ctx, labels[i][1], r.x + r.w / 2, r.y + 52, 13, PALETTE.ink, 'bold', 'center', 'Verdana, sans-serif');
    text(ctx, labels[i][2], r.x + r.w / 2, r.y + 68, 11, PALETTE.softInk, 'bold', 'center', 'Verdana, sans-serif');
    if (key.startsWith('seed:')) {
      const n = G.seeds[key.slice(5)] || 0;
      ctx.fillStyle = n > 0 ? '#5a9e4b' : '#c9c9c9';
      ctx.beginPath(); ctx.arc(r.x + r.w - 12, r.y + 12, 11, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${n}`, r.x + r.w - 12, r.y + 13, 12, '#fff', 'bold', 'center', 'Verdana, sans-serif');
    }
  }
  // well button
  const w = LAYOUT.well;
  ctx.fillStyle = '#dceefb';
  rr(ctx, w.x, w.y, w.w, w.h, 12); ctx.fill();
  ctx.strokeStyle = '#7aa8c9'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '🪣', w.x + w.w / 2, w.y + 26, 24, '#333', 'bold', 'center');
  text(ctx, 'Well', w.x + w.w / 2, w.y + 54, 13, '#2a5a7a', 'bold', 'center', 'Verdana, sans-serif');
  text(ctx, 'refill', w.x + w.w / 2, w.y + 69, 11, '#5a8aa5', 'bold', 'center', 'Verdana, sans-serif');
}

function drawCounts(ctx, G) {
  const c = LAYOUT.counts;
  text(ctx, 'SEEDS', c.x, c.y + 12, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  let x = c.x + 70;
  for (const id of CROP_ORDER) {
    text(ctx, `${CROPS[id].name} ${G.seeds[id] || 0}`, x, c.y + 12, 15, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    x += 130;
  }
  text(ctx, 'HARVESTED', c.x, c.y + 38, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  x = c.x + 110;
  for (const id of CROP_ORDER) {
    text(ctx, `${CROPS[id].name} ${G.harvested[id] || 0}`, x, c.y + 38, 15, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    x += 130;
  }
}

function drawGuide(ctx, G) {
  const g = LAYOUT.guide;
  text(ctx, 'CROP GUIDE', g.x, g.y + 8, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  const cw = (g.w - 4 * 10) / 5;
  CROP_ORDER.forEach((id, i) => {
    const c = CROPS[id];
    const x = g.x + i * (cw + 10), y = g.y + 20;
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, x, y, cw, 92, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
    drawPlant(ctx, id, 3, 1, false, x + 26, y + 62, 0.7, G.time);
    text(ctx, c.name, x + 48, y + 22, 17, PALETTE.ink, 'bold', 'left');
    text(ctx, `${c.growS}s · sells ${c.sell}`, x + 48, y + 46, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
    text(ctx, `×2 in ${SEASON_LABEL[c.fav]}`, x + 48, y + 70, 13, PALETTE.goldDark, 'bold', 'left', 'Verdana, sans-serif');
  });
}

function drawQuests(ctx, G) {
  const q = LAYOUT.quests;
  text(ctx, 'QUESTS', q.x, q.y + 8, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  const cw = (q.w - 2 * 12) / 3;
  G.quests.forEach((quest, i) => {
    const x = q.x + i * (cw + 12), y = q.y + 22;
    ctx.fillStyle = quest.done ? '#e6f4d8' : PALETTE.panel;
    rr(ctx, x, y, cw, 180, 12); ctx.fill();
    ctx.strokeStyle = quest.done ? '#7fae5a' : PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '📜', x + 22, y + 30, 22, '#333', 'bold', 'left');
    const label = quest.label;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 17px Verdana, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    // wrap label to two lines if long
    const words = label.split(' ');
    let line1 = '', line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 18) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    text(ctx, line1, x + 52, y + 26, 17, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    if (line2) text(ctx, line2, x + 52, y + 50, 17, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    // progress bar
    const by = y + 84;
    ctx.fillStyle = '#e3d3a8';
    rr(ctx, x + 16, by, cw - 32, 18, 9); ctx.fill();
    const f = Math.min(1, quest.progress / quest.target);
    ctx.fillStyle = quest.done ? '#7fae5a' : '#e9b949';
    if (f > 0) { rr(ctx, x + 16, by, (cw - 32) * f, 18, 9); ctx.fill(); }
    text(ctx, `${Math.min(quest.progress, quest.target)} / ${quest.target}`, x + cw / 2, by + 9, 13, PALETTE.ink, 'bold', 'center', 'Verdana, sans-serif');
    text(ctx, quest.done ? '✓ Done!' : `Reward +${quest.reward} coins`, x + cw / 2, by + 44, 15, quest.done ? '#5a8a3a' : PALETTE.goldDark, 'bold', 'center', 'Verdana, sans-serif');
    if (quest.done) text(ctx, 'A new quest is coming…', x + cw / 2, by + 74, 12, PALETTE.softInk, 'bold', 'center', 'Verdana, sans-serif');
  });
}

function drawFooter(ctx, G) {
  const f = LAYOUT.footer;
  text(ctx, 'Golden Acres · a farming game for make.fun', f.x + 24, f.y + 14, 12, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  text(ctx, `${G.muted ? 'Sound off (M)' : 'Sound on (M)'} · Best day: ${G.stats.bestDay} coins`, CANVAS_W - 24, f.y + 14, 12, PALETTE.softInk, 'bold', 'right', 'Verdana, sans-serif');
}

function drawParticles(ctx, G) {
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawFloats(ctx, G) {
  for (const fl of G.floats) {
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    text(ctx, fl.text, fl.x, fl.y, 20, fl.color, 'bold', 'center');
  }
  ctx.globalAlpha = 1;
}
function drawBanner(ctx, G) {
  ctx.fillStyle = 'rgba(74,50,32,0.92)';
  const w = ctx.measureText(G.msg).width + 60;
  rr(ctx, CANVAS_W / 2 - w / 2 - 60, 130, w + 120, 52, 26); ctx.fill();
  text(ctx, G.msg, CANVAS_W / 2, 157, 22, '#ffe9a8', 'bold', 'center');
}

function drawShop(ctx, G) {
  const s = LAYOUT.shop;
  ctx.fillStyle = 'rgba(40,26,12,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, s.x, s.y, s.w, s.h, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.goldDark; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '🛒 SHOP', s.x + 30, s.y + 40, 30, PALETTE.ink, 'bold', 'left');
  text(ctx, `Coins: ${G.coins}`, s.x + s.w - 30, s.y + 40, 24, PALETTE.goldDark, 'bold', 'right');
  text(ctx, 'B or click outside to close', s.x + s.w - 30, s.y + 72, 13, PALETTE.softInk, 'bold', 'right', 'Verdana, sans-serif');
  // seeds
  text(ctx, 'SEEDS', s.x + 30, s.y + 100, 16, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  let y = s.y + 130;
  for (const id of CROP_ORDER) {
    const c = CROPS[id];
    ctx.fillStyle = '#fbf1d3';
    rr(ctx, s.x + 30, y, s.w - 60, 64, 10); ctx.fill();
    drawPlant(ctx, id, 3, 1, false, s.x + 62, y + 48, 0.65, G.time);
    text(ctx, `${c.name} seed`, s.x + 96, y + 22, 19, PALETTE.ink, 'bold', 'left');
    text(ctx, `${c.growS}s to grow · sells ${c.sell} · ×2 in ${SEASON_LABEL[c.fav]}`, s.x + 96, y + 46, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
    const afford = G.coins >= c.seedPrice;
    ctx.fillStyle = afford ? '#5a9e4b' : '#b0a080';
    rr(ctx, s.x + s.w - 180, y + 10, 150, 44, 10); ctx.fill();
    text(ctx, `Buy · ${c.seedPrice}¢`, s.x + s.w - 105, y + 32, 17, '#fff', 'bold', 'center', 'Verdana, sans-serif');
    y += 76;
  }
  // upgrades
  y += 14;
  text(ctx, 'UPGRADES — lasting boosts', s.x + 30, y, 16, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  y += 34;
  for (const id of UPGRADE_ORDER) {
    const u = UPGRADES[id];
    const owned = id === 'fertilizer' ? G.owned.fertilizerCharges > 0 : G.owned[id];
    ctx.fillStyle = owned ? '#e6f4d8' : '#fbf1d3';
    rr(ctx, s.x + 30, y, s.w - 60, 72, 10); ctx.fill();
    text(ctx, u.name, s.x + 48, y + 20, 19, PALETTE.ink, 'bold', 'left');
    text(ctx, u.desc, s.x + 48, y + 48, 13, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
    if (owned) {
      ctx.fillStyle = '#5a9e4b';
      rr(ctx, s.x + s.w - 190, y + 14, 160, 44, 10); ctx.fill();
      text(ctx, id === 'fertilizer' ? `✓ ${G.owned.fertilizerCharges} left` : '✓ Owned', s.x + s.w - 110, y + 36, 16, '#fff', 'bold', 'center', 'Verdana, sans-serif');
    } else {
      const afford = G.coins >= u.price;
      ctx.fillStyle = afford ? '#5a9e4b' : '#b0a080';
      rr(ctx, s.x + s.w - 190, y + 14, 160, 44, 10); ctx.fill();
      text(ctx, `Buy · ${u.price}¢`, s.x + s.w - 110, y + 36, 16, '#fff', 'bold', 'center', 'Verdana, sans-serif');
    }
    y += 84;
  }
  // shop hit rects for main.js
  G.shopRects = computeShopRects(G);
}

function computeShopRects(G) {
  const s = LAYOUT.shop;
  const rects = [];
  let y = s.y + 130;
  for (const id of CROP_ORDER) {
    rects.push({ kind: 'seed', id, x: s.x + s.w - 180, y: y + 10, w: 150, h: 44 });
    y += 76;
  }
  y += 14 + 34;
  for (const id of UPGRADE_ORDER) {
    rects.push({ kind: 'upgrade', id, x: s.x + s.w - 190, y: y + 14, w: 160, h: 44 });
    y += 84;
  }
  return rects;
}

function drawTitle(ctx, G) {
  // warm sky + big field backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, '#a8d8f0');
  grad.addColorStop(0.5, '#f6e8c8');
  grad.addColorStop(1, '#86b364');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(760, 130, 46, 0, Math.PI * 2); ctx.fill();
  // decorative crops row
  for (let i = 0; i < 8; i++) {
    drawPlant(ctx, CROP_ORDER[i % 5], 3, 1, i === 4, 90 + i * 100, 1180, 1.6, G.time + i);
  }
  text(ctx, '🌻', CANVAS_W / 2, 180, 90, '#333', 'bold', 'center');
  text(ctx, 'GOLDEN ACRES', CANVAS_W / 2, 300, 72, '#6b4a1e', 'bold', 'center');
  text(ctx, 'TILL · PLANT · WATER · HARVEST', CANVAS_W / 2, 360, 22, '#8a6a44', 'bold', 'center', 'Verdana, sans-serif');
  // how-to-play panel
  ctx.fillStyle = 'rgba(255,246,221,0.95)';
  rr(ctx, 110, 420, CANVAS_W - 220, 500, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO PLAY', CANVAS_W / 2, 460, 26, PALETTE.ink, 'bold', 'center');
  const lines = [
    ['🪓 Hoe', 'till wild grass into soil'],
    ['🌱 Seeds (4–8)', 'plant in tilled soil'],
    ['💧 Water', 'crops only grow while watered'],
    ['🧺 Harvest', 'ripe crops pay coins'],
    ['🪣 Well', 'refills your watering can'],
    ['🐦 Crow', 'click it fast or it eats a crop'],
    ['✨ Golden', '1 in 20 seeds pays 5×'],
    ['📜 Quests', 'finish objectives for coin rewards'],
    ['🛒 Shop (B)', 'seeds + lasting upgrades'],
    ['🌦 Seasons', '7 days each · favourite crops pay ×2'],
  ];
  lines.forEach(([a, b], i) => {
    const y = 500 + i * 40;
    text(ctx, a, 150, y, 18, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    text(ctx, b, 360, y, 17, PALETTE.softInk, 'bold', 'left', 'Verdana, sans-serif');
  });
  if (G.stats.bestDay > 0) {
    text(ctx, `Best day so far: ${G.stats.bestDay} coins`, CANVAS_W / 2, 950, 18, PALETTE.goldDark, 'bold', 'center', 'Verdana, sans-serif');
  }
  // start button
  const b = LAYOUT.titleStart;
  ctx.fillStyle = '#e9b949';
  rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
  ctx.strokeStyle = '#b98a1e'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '▶  START FARMING', CANVAS_W / 2, b.y + 40, 26, '#5d3a10', 'bold', 'center');
  text(ctx, 'Click START or press Enter', CANVAS_W / 2, b.y + 104, 14, '#8a6a44', 'bold', 'center', 'Verdana, sans-serif');
}

function drawSummary(ctx, G) {
  const s = G.summary;
  const r = LAYOUT.summary;
  ctx.fillStyle = 'rgba(40,26,12,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, r.x, r.y, r.w, r.h, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.goldDark; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, `🌙 Day ${s.day} complete`, CANVAS_W / 2, r.y + 44, 32, PALETTE.ink, 'bold', 'center');
  text(ctx, `${SEASON_LABEL[s.season]} · ${s.rainy ? 'a rainy day' : 'a sunny day'}`, CANVAS_W / 2, r.y + 82, 16, PALETTE.softInk, 'bold', 'center', 'Verdana, sans-serif');
  const rows = [
    ['🌾 Harvested', `${s.harvested} crops`],
    ['🪙 Earned', `${s.earned} coins`],
    ['📜 Quests finished', `${s.quests}`],
    ['✨ Golden crops', `${s.golden}`],
    ['🐦 Crows shooed', `${s.crows}`],
    ['💧 Plots watered', `${s.watered}`],
  ];
  rows.forEach(([a, b], i) => {
    const y = r.y + 140 + i * 52;
    text(ctx, a, r.x + 40, y, 20, PALETTE.ink, 'bold', 'left', 'Verdana, sans-serif');
    text(ctx, b, r.x + r.w - 40, y, 20, PALETTE.goldDark, 'bold', 'right', 'Verdana, sans-serif');
  });
  const tipY = r.y + 140 + rows.length * 52 + 10;
  text(ctx, '💡 ' + s.tip, CANVAS_W / 2, tipY, 16, PALETTE.softInk, 'bold', 'center', 'Verdana, sans-serif');
  text(ctx, `Best day so far: ${G.stats.bestDay} coins`, CANVAS_W / 2, tipY + 44, 18, PALETTE.goldDark, 'bold', 'center', 'Verdana, sans-serif');
  const b = LAYOUT.summaryBtn;
  ctx.fillStyle = '#e9b949';
  rr(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill();
  ctx.strokeStyle = '#b98a1e'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '▶  NEXT DAY', CANVAS_W / 2, b.y + 34, 24, '#5d3a10', 'bold', 'center');
}

function drawPaused(ctx, G) {
  ctx.fillStyle = 'rgba(40,26,12,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  text(ctx, '⏸ PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 20, 48, '#fff6dd', 'bold', 'center');
  text(ctx, 'Press P to resume', CANVAS_W / 2, CANVAS_H / 2 + 40, 20, '#ffe9a8', 'bold', 'center', 'Verdana, sans-serif');
}
