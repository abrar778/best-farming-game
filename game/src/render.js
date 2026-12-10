// Golden Acres — all canvas drawing, layout, and hit-testing.
// Original canvas art only: every crop, the farmer, the crow and the UI are
// drawn with paths and shapes. No images, no external assets.

import { CROPS, CROP_ORDER, SEASONS, SEASON_COLORS, UPGRADES, UPGRADE_ORDER, TOOL_LABELS } from './config.js';

export const W = 900;
export const H = 1280;

export const LAYOUT = {
  header: { x: 0, y: 0, w: 900, h: 96 },
  farm: { x: 36, y: 116, plot: 128, gap: 12, cols: 6, rows: 4 },
  toolbar: { x: 3, y: 676, w: 84, h: 92, gap: 6 },
  counts: { x: 24, y: 776, h: 52 },
  guide: { x: 24, y: 836, h: 112 },
  quests: { x: 24, y: 958, h: 182 },
  footer: { x: 24, y: 1150, h: 118 },
};

export const TOOLBAR = ['hoe', 'water', 'harvest', 'seed:wheat', 'seed:carrot', 'seed:tomato', 'seed:berry', 'seed:pumpkin', 'shop', 'well'];

export function plotRect(col, row) {
  const f = LAYOUT.farm;
  return { x: f.x + col * (f.plot + f.gap), y: f.y + row * (f.plot + f.gap), w: f.plot, h: f.plot };
}

export function plotAt(x, y) {
  const f = LAYOUT.farm;
  for (let r = 0; r < f.rows; r++) {
    for (let c = 0; c < f.cols; c++) {
      const p = plotRect(c, r);
      if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) return { col: c, row: r };
    }
  }
  return null;
}

export function toolbarRect(i) {
  const t = LAYOUT.toolbar;
  return { x: t.x + i * (t.w + t.gap), y: t.y, w: t.w, h: t.h };
}

export function toolbarAt(x, y) {
  for (let i = 0; i < TOOLBAR.length; i++) {
    const r = toolbarRect(i);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return TOOLBAR[i];
  }
  return null;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, s, x, y, size, color, weight = 'bold', align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / 7) % 4];
}

function dayFraction(state) {
  return Math.min(1, state.dayTime / 75);
}

// ---- main entry ------------------------------------------------------------

export function render(ctx, state) {
  drawSky(ctx, state);
  drawHeader(ctx, state);
  drawFarm(ctx, state);
  drawToolbar(ctx, state);
  drawCounts(ctx, state);
  drawCropGuide(ctx, state);
  drawQuests(ctx, state);
  drawFooter(ctx, state);
  if (state.shopOpen) drawShop(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.screen === 'summary') drawSummary(ctx, state);
  if (state.paused && state.screen === 'play') drawPaused(ctx, state);
}

// ---- sky / ground ----------------------------------------------------------

function drawSky(ctx, state) {
  const f = dayFraction(state);
  const season = seasonOf(state.day);
  // Grass field fills the whole stage; the header sits on a cream band.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (season === 'Winter') { g.addColorStop(0, '#cfe0ea'); g.addColorStop(1, '#9fb8c8'); }
  else if (season === 'Autumn') { g.addColorStop(0, '#c9a35a'); g.addColorStop(1, '#a87f3e'); }
  else if (season === 'Summer') { g.addColorStop(0, '#8fce62'); g.addColorStop(1, '#6db04a'); }
  else { g.addColorStop(0, '#93d06a'); g.addColorStop(1, '#74b84e'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Night falls over the last third of the day: dark veil, stars, moon.
  if (f > 0.62) {
    const a = Math.min(0.55, (f - 0.62) * 1.4);
    ctx.fillStyle = `rgba(10, 18, 48, ${a})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(255, 255, 220, ${Math.min(1, a * 2)})`;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173 + 41) % W;
      const sy = (i * 97 + 23) % 620;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(state.time * 1.3 + i));
      ctx.globalAlpha = tw * a * 1.6;
      ctx.fillRect(sx, sy, 3, 3);
    }
    ctx.globalAlpha = 1;
    // Moon, top right.
    ctx.fillStyle = '#f4ead0';
    ctx.beginPath(); ctx.arc(800, 150, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ddd2ae';
    ctx.beginPath(); ctx.arc(790, 142, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(812, 160, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Header band.
  ctx.fillStyle = '#f6e8c8';
  ctx.fillRect(0, 0, W, 96);
  ctx.fillStyle = '#c9a35a';
  ctx.fillRect(0, 94, W, 4);

  // Rain streaks.
  if (state.rain) {
    ctx.strokeStyle = 'rgba(180, 210, 255, 0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 46; i++) {
      const rx = (i * 197 + state.time * 260) % W;
      const ry = (i * 131 + state.time * 520) % H;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 22);
      ctx.stroke();
    }
  }
}

// ---- header ----------------------------------------------------------------

function drawHeader(ctx, state) {
  const season = seasonOf(state.day);
  text(ctx, '✳ GOLDEN ACRES', 24, 30, 30, '#5a3d16', 'bold', 'left');
  text(ctx, 'TILL · PLANT · WATER · HARVEST', 24, 62, 14, '#8a6a3a', 'bold', 'left');

  text(ctx, `Day ${state.day}`, 450, 28, 30, '#5a3d16');
  ctx.fillStyle = SEASON_COLORS[season];
  rr(ctx, 380, 48, 140, 26, 13);
  ctx.fill();
  text(ctx, `${season} · ${state.rain ? 'Rainy' : 'Sunny'}`, 450, 62, 15, '#ffffff');

  // Day progress bar.
  const f = dayFraction(state);
  rr(ctx, 560, 52, 120, 12, 6);
  ctx.fillStyle = '#e0cfa8';
  ctx.fill();
  rr(ctx, 560, 52, 120 * f, 12, 6);
  ctx.fillStyle = '#e8b93b';
  ctx.fill();
  ctx.strokeStyle = '#a87f1e';
  ctx.lineWidth = 1;
  rr(ctx, 560, 52, 120, 12, 6);
  ctx.stroke();
  text(ctx, `${String(Math.floor(f * 24)).padStart(2, '0')}:00`, 620, 82, 13, '#5a3d16');

  // Coins pill.
  rr(ctx, 726, 10, 150, 36, 18);
  ctx.fillStyle = '#fff6da';
  ctx.fill();
  ctx.strokeStyle = '#c9a35a';
  ctx.stroke();
  ctx.fillStyle = '#e8b93b';
  ctx.beginPath(); ctx.arc(748, 28, 11, 0, Math.PI * 2); ctx.fill();
  text(ctx, '¢', 748, 29, 15, '#7a5a10');
  text(ctx, `${state.coins}`, 766, 29, 22, '#5a3d16', 'bold', 'left');

  // Water pill.
  rr(ctx, 726, 52, 150, 36, 18);
  ctx.fillStyle = '#e8f4ff';
  ctx.fill();
  ctx.strokeStyle = '#7aa8d8';
  ctx.stroke();
  text(ctx, '💧', 748, 70, 18, '#3a6a9a');
  const cap = state.upgrades.bigCan ? 20 : 12;
  text(ctx, `${state.water} / ${cap}`, 766, 71, 20, '#2a4a6a', 'bold', 'left');
}

// ---- farm ------------------------------------------------------------------

function drawFarm(ctx, state) {
  const f = LAYOUT.farm;
  // Farm bed.
  rr(ctx, f.x - 14, f.y - 14, f.cols * (f.plot + f.gap) - f.gap + 28, f.rows * (f.plot + f.gap) - f.gap + 28, 18);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fill();

  for (let r = 0; r < f.rows; r++) {
    for (let c = 0; c < f.cols; c++) {
      const plot = state.plots[r * f.cols + c];
      const p = plotRect(c, r);
      drawPlot(ctx, state, plot, p, c, r);
    }
  }

  // Sprinkler posts (owned): two posts at the farm's left edge, spraying.
  if (state.upgrades.sprinkler) {
    for (const [px, py] of [[f.x - 8, f.y + 60], [f.x - 8, f.y + 420]]) {
      ctx.fillStyle = '#5a6a7a';
      ctx.fillRect(px, py, 8, 46);
      ctx.fillStyle = '#3a4a5a';
      ctx.beginPath(); ctx.arc(px + 4, py, 9, 0, Math.PI * 2); ctx.fill();
      if (state.sprinklerSpray > 0) {
        ctx.strokeStyle = 'rgba(140, 200, 255, 0.85)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          const a = -0.5 + i * 0.35;
          ctx.beginPath();
          ctx.moveTo(px + 10, py + 4);
          ctx.lineTo(px + 10 + Math.cos(a) * 70, py + 4 + Math.sin(a) * 70 + 26);
          ctx.stroke();
        }
      }
    }
  }

  // Farmer.
  const fp = plotRect(state.farmer.col, state.farmer.row);
  drawFarmer(ctx, fp.x + fp.w / 2, fp.y + fp.h - 12, state.time);

  // Crow.
  if (state.crow) {
    const cp = plotRect(state.crow.col, state.crow.row);
    drawCrow(ctx, cp.x + cp.w / 2, cp.y + 26, state.crow.left);
  }

  // Particles.
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    if (pt.kind === 'coin') {
      ctx.fillStyle = '#f4c542';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a87f1e';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'water') {
      ctx.fillStyle = '#5aa8e8';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'dirt') {
      ctx.fillStyle = '#7a5a34';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Floating texts.
  for (const ft of state.floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
    text(ctx, ft.text, ft.x, ft.y, ft.size, ft.color);
  }
  ctx.globalAlpha = 1;
}

function drawPlot(ctx, state, plot, p, c, r) {
  // Base: wild grass or tilled soil.
  if (plot.tilled) {
    rr(ctx, p.x, p.y, p.w, p.h, 12);
    ctx.fillStyle = plot.watered ? '#5a3d22' : '#7a5230';
    ctx.fill();
    ctx.strokeStyle = '#4a2f18';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Furrows.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 4;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x + 10, p.y + (p.h / 4) * i);
      ctx.lineTo(p.x + p.w - 10, p.y + (p.h / 4) * i);
      ctx.stroke();
    }
    if (plot.watered) {
      ctx.fillStyle = 'rgba(90, 160, 230, 0.25)';
      rr(ctx, p.x + 4, p.y + 4, p.w - 8, p.h - 8, 10);
      ctx.fill();
    }
  } else {
    rr(ctx, p.x, p.y, p.w, p.h, 12);
    ctx.fillStyle = '#5da244';
    ctx.fill();
    ctx.strokeStyle = '#3e7a2e';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Grass tufts.
    ctx.strokeStyle = '#4c8a38';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const gx = p.x + 18 + i * 22 + ((i * 37) % 11);
      const gy = p.y + 24 + ((i * 53) % 70);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 4, gy - 14);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 4, gy - 15);
      ctx.stroke();
    }
  }

  // Selected plot highlight (farmer's plot).
  if (state.farmer.col === c && state.farmer.row === r && state.screen === 'play') {
    ctx.strokeStyle = '#ffe98a';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    rr(ctx, p.x + 2, p.y + 2, p.w - 4, p.h - 4, 12);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Crop.
  if (plot.crop) drawCrop(ctx, plot, p);

  // Golden outline + sparkles.
  if (plot.crop && plot.golden) {
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    rr(ctx, p.x + 3, p.y + 3, p.w - 6, p.h - 6, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '★ GOLDEN', p.x + p.w / 2, p.y + 14, 13, '#ffd94a');
    for (let i = 0; i < 3; i++) {
      const sx = p.x + 20 + ((i * 41 + Math.floor(state.time * 2)) % 88);
      const sy = p.y + 30 + ((i * 29) % 60);
      ctx.fillStyle = 'rgba(255, 233, 138, 0.9)';
      ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCrop(ctx, plot, p, showRipe = true) {
  const crop = CROPS[plot.crop];
  const cx = p.x + p.w / 2;
  const base = p.y + p.h - 16;
  // Swell within a stage: the plant breathes as it grows toward the next stage.
  const within = (plot.progress * 4) % 1;
  const swell = 1 + within * 0.12 + Math.sin(plot.sway || 0) * 0.02;
  const s = p.w / 128 * swell;
  const stage = plot.stage;
  ctx.save();
  ctx.translate(cx, base);
  ctx.scale(s, s);
  if (plot.crop === 'wheat') {
    const n = stage === 0 ? 2 : stage === 1 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const ox = (i - (n - 1) / 2) * 16;
      const hgt = 26 + stage * 14 + (i % 2) * 6;
      ctx.strokeStyle = stage < 3 ? crop.sprout : crop.ripe;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox + (i % 2 ? 4 : -4), -hgt); ctx.stroke();
      if (stage >= 2) {
        ctx.fillStyle = stage < 3 ? crop.mid : crop.ripe;
        ctx.beginPath(); ctx.ellipse(ox + (i % 2 ? 4 : -4), -hgt - 6, 5, 10, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (plot.crop === 'carrot') {
    // Leaves.
    ctx.strokeStyle = '#4c8a38';
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 8, -8); ctx.lineTo(i * 12, -26 - stage * 6); ctx.stroke();
    }
    // Orange body, more visible as it ripens.
    const body = 10 + stage * 9;
    ctx.fillStyle = crop.ripe;
    ctx.beginPath();
    ctx.moveTo(-body / 2, -8);
    ctx.lineTo(body / 2, -8);
    ctx.lineTo(0, -8 + body + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = crop.dark;
    ctx.fillRect(-body / 2 + 2, -6, body - 4, 3);
  } else if (plot.crop === 'tomato') {
    // Bush.
    ctx.fillStyle = '#4c8a38';
    ctx.beginPath(); ctx.ellipse(0, -14 - stage * 5, 26 + stage * 6, 16 + stage * 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-16, -8, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, -8, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Fruit.
    const fruits = stage === 0 ? 0 : stage === 1 ? 2 : stage === 2 ? 4 : 6;
    for (let i = 0; i < fruits; i++) {
      const fx = [-20, 0, 20, -10, 10, 0][i];
      const fy = [-18, -26, -18, -8, -8, -34][i];
      ctx.fillStyle = stage >= 2 ? crop.ripe : '#7ab85a';
      ctx.beginPath(); ctx.arc(fx, fy - stage * 3, 7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (plot.crop === 'berry') {
    ctx.strokeStyle = '#5a4a8a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30 - stage * 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(-16, -30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(16, -30); ctx.stroke();
    const berries = stage === 0 ? 1 : stage === 1 ? 3 : stage === 2 ? 5 : 8;
    for (let i = 0; i < berries; i++) {
      const bx = [-14, 14, 0, -8, 8, -20, 20, 0][i];
      const by = [-32, -32, -40 - stage * 6, -22, -22, -18, -18, -48][i];
      ctx.fillStyle = stage >= 2 ? crop.ripe : crop.sprout;
      ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (plot.crop === 'pumpkin') {
    // Vine.
    ctx.strokeStyle = '#4c8a38';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-20, -14, -30, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(20, -16, 32, -8); ctx.stroke();
    // Pumpkin body.
    const pr = 12 + stage * 9;
    ctx.fillStyle = stage >= 1 ? crop.ripe : '#7ab85a';
    ctx.beginPath(); ctx.ellipse(0, -pr - 4, pr, pr * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = crop.dark;
    ctx.lineWidth = 2;
    for (const off of [-pr / 2, 0, pr / 2]) {
      ctx.beginPath(); ctx.ellipse(off, -pr - 4, pr / 3, pr * 0.85, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    }
    ctx.strokeStyle = '#4c8a38';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -pr * 2 - 2); ctx.lineTo(4, -pr * 2 - 12); ctx.stroke();
  }
  ctx.restore();

  // Ripe marker on a dark pill so it stays readable over the crop art.
  // (Only on farm plots, never on the crop-guide miniatures.)
  if (showRipe && plot.stage >= 3) {
    ctx.fillStyle = 'rgba(40, 26, 8, 0.55)';
    rr(ctx, p.x + p.w / 2 - 34, p.y + p.h - 22, 68, 18, 9);
    ctx.fill();
    text(ctx, '✓ ripe', p.x + p.w / 2, p.y + p.h - 13, 12, '#fff6da');
  }
}

function drawFarmer(ctx, x, y, t) {
  const bob = Math.sin(t * 3) * 2;
  // Body (blue overalls).
  ctx.fillStyle = '#3a6ac0';
  rr(ctx, x - 13, y - 34 + bob, 26, 26, 8);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#f4c89a';
  ctx.beginPath(); ctx.arc(x, y - 42 + bob, 12, 0, Math.PI * 2); ctx.fill();
  // Straw hat.
  ctx.fillStyle = '#e8c85a';
  ctx.beginPath(); ctx.ellipse(x, y - 48 + bob, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 50 + bob, 9, Math.PI, 0); ctx.fill();
  // Boots.
  ctx.fillStyle = '#5a3d16';
  ctx.fillRect(x - 12, y - 10, 9, 8);
  ctx.fillRect(x + 3, y - 10, 9, 8);
}

function drawCrow(ctx, x, y, left) {
  // Body.
  ctx.fillStyle = '#22222a';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 22, 15, 0, 0, Math.PI * 2); ctx.fill();
  // Head + beak.
  ctx.beginPath(); ctx.arc(x + 16, y - 4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8a83b';
  ctx.beginPath(); ctx.moveTo(x + 26, y - 6); ctx.lineTo(x + 38, y - 2); ctx.lineTo(x + 26, y + 2); ctx.closePath(); ctx.fill();
  // Eye.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + 19, y - 7, 3, 0, Math.PI * 2); ctx.fill();
  // Wing.
  ctx.fillStyle = '#3a3a44';
  ctx.beginPath(); ctx.ellipse(x - 4, y + 6, 14, 8, -0.4, 0, Math.PI * 2); ctx.fill();
  // Tail.
  ctx.fillStyle = '#22222a';
  ctx.beginPath(); ctx.moveTo(x - 20, y + 4); ctx.lineTo(x - 34, y + 14); ctx.lineTo(x - 18, y + 14); ctx.closePath(); ctx.fill();
  // "!" bubble.
  ctx.fillStyle = '#d84040';
  ctx.beginPath(); ctx.arc(x + 30, y - 34, 14, 0, Math.PI * 2); ctx.fill();
  text(ctx, '!', x + 30, y - 33, 20, '#ffffff');
  // Time left bar.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  rr(ctx, x - 24, y + 30, 48, 6, 3);
  ctx.fill();
  ctx.fillStyle = '#d84040';
  rr(ctx, x - 24, y + 30, 48 * Math.max(0, left / 12), 6, 3);
  ctx.fill();
}

// ---- toolbar / counts / guide / quests / footer ------------------------------

function toolIcon(ctx, tool, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 48, s / 48);
  if (tool === 'hoe') {
    ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-8, 14); ctx.lineTo(8, -14); ctx.stroke();
    ctx.fillStyle = '#b8c8d8';
    ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(20, -8); ctx.lineTo(12, 0); ctx.closePath(); ctx.fill();
  } else if (tool === 'water') {
    ctx.fillStyle = '#5aa8e8';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(14, 2, 0, 16); ctx.quadraticCurveTo(-14, 2, 0, -16); ctx.fill();
  } else if (tool === 'harvest') {
    ctx.strokeStyle = '#c9a35a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 2, 14, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    ctx.fillStyle = '#e8b93b';
    ctx.beginPath(); ctx.arc(-10, -6, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, -6, 4, 0, Math.PI * 2); ctx.fill();
  } else if (tool.startsWith('seed:')) {
    const id = tool.split(':')[1];
    const c = CROPS[id];
    ctx.fillStyle = c.ripe;
    ctx.beginPath(); ctx.ellipse(0, 4, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.sprout;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(-6, -16); ctx.lineTo(6, -16); ctx.closePath(); ctx.fill();
  } else if (tool === 'fertilizer') {
    ctx.fillStyle = '#c05a8a';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(10, 0); ctx.lineTo(0, 16); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
  } else if (tool === 'shop') {
    ctx.fillStyle = '#7a4fd0';
    rr(ctx, -16, -10, 32, 22, 4); ctx.fill();
    ctx.fillStyle = '#5a3d16';
    ctx.fillRect(-12, 12, 4, 8); ctx.fillRect(8, 12, 4, 8);
    text(ctx, '$', 0, 2, 16, '#ffffff');
  } else if (tool === 'well') {
    ctx.fillStyle = '#5aa8e8';
    rr(ctx, -14, -4, 28, 20, 4); ctx.fill();
    ctx.fillStyle = '#3a6a9a';
    ctx.fillRect(-16, -12, 32, 8);
    text(ctx, '≈', 0, 7, 16, '#ffffff');
  }
  ctx.restore();
}

function drawToolbar(ctx, state) {
  const t = LAYOUT.toolbar;
  for (let i = 0; i < TOOLBAR.length; i++) {
    const tool = TOOLBAR[i];
    const r = toolbarRect(i);
    const selected = state.tool === tool;
    rr(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = selected ? '#ffe9a8' : '#fff6da';
    ctx.fill();
    ctx.strokeStyle = selected ? '#c98a1e' : '#c9a35a';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.stroke();
    toolIcon(ctx, tool, r.x + r.w / 2, r.y + 32, 40);
    const label = TOOL_LABELS[tool] || (tool === 'shop' ? 'Shop' : tool === 'well' ? 'Well' : tool);
    text(ctx, label, r.x + r.w / 2, r.y + 66, 13, '#5a3d16');
    // Key hint + count.
    const keyFor = { hoe: '1', water: '2', harvest: '3', 'seed:wheat': '4', 'seed:carrot': '5', 'seed:tomato': '6', 'seed:berry': '7', 'seed:pumpkin': '8', fertilizer: '9', shop: 'B', well: '' }[tool];
    if (keyFor) text(ctx, keyFor, r.x + 12, r.y + 12, 11, '#a87f1e', 'bold', 'left');
    if (tool.startsWith('seed:')) {
      const n = state.seeds[tool.split(':')[1]];
      ctx.fillStyle = n > 0 ? '#3a7a2e' : '#b04040';
      ctx.beginPath(); ctx.arc(r.x + r.w - 14, r.y + 12, 11, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${n}`, r.x + r.w - 14, r.y + 13, 12, '#ffffff');
    }
    if (tool === 'fertilizer') {
      const n = state.upgrades.fertilizer;
      ctx.fillStyle = n > 0 ? '#3a7a2e' : '#b04040';
      ctx.beginPath(); ctx.arc(r.x + r.w - 14, r.y + 12, 11, 0, Math.PI * 2); ctx.fill();
      text(ctx, `${n}`, r.x + r.w - 14, r.y + 13, 12, '#ffffff');
    }
  }
}

function drawCounts(ctx, state) {
  const y1 = LAYOUT.counts.y + 14;
  const y2 = LAYOUT.counts.y + 38;
  let x = 24;
  text(ctx, 'SEEDS', x, y1, 13, '#5a3d16', 'bold', 'left');
  x += 62;
  for (const id of CROP_ORDER) {
    text(ctx, `${CROPS[id].name} ${state.seeds[id]}`, x, y1, 15, '#3a2a10', 'bold', 'left');
    x += 108;
  }
  x = 24;
  text(ctx, 'HARVESTED', x, y2, 13, '#5a3d16', 'bold', 'left');
  x += 96;
  for (const id of CROP_ORDER) {
    text(ctx, `${CROPS[id].name} ${state.harvested[id] || 0}`, x, y2, 15, '#3a2a10', 'bold', 'left');
    x += 108;
  }
}

function drawCropGuide(ctx, state) {
  const g = LAYOUT.guide;
  text(ctx, 'CROP GUIDE', g.x, g.y + 8, 13, '#5a3d16', 'bold', 'left');
  const cw = 164;
  const gap = 10;
  for (let i = 0; i < CROP_ORDER.length; i++) {
    const id = CROP_ORDER[i];
    const c = CROPS[id];
    const x = g.x + i * (cw + gap);
    const y = g.y + 20;
    rr(ctx, x, y, cw, 88, 10);
    ctx.fillStyle = '#fff6da';
    ctx.fill();
    ctx.strokeStyle = '#c9a35a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Mini crop drawing (no ripe marker on the guide miniature).
    const fake = { crop: id, stage: 3, progress: 0.99, golden: false, sway: 0 };
    drawCrop(ctx, fake, { x: x - 6, y: y - 6, w: 64, h: 88 }, false);
    text(ctx, c.name, x + 58, y + 20, 16, '#5a3d16', 'bold', 'left');
    text(ctx, `${c.grow}s · sells ${c.sell}`, x + 58, y + 44, 13, '#5a3d16', 'bold', 'left');
    text(ctx, `×2 in ${c.season}`, x + 58, y + 66, 13, '#8a6a3a', 'bold', 'left');
  }
}

function drawQuests(ctx, state) {
  const q = LAYOUT.quests;
  text(ctx, 'QUESTS', q.x, q.y + 8, 13, '#5a3d16', 'bold', 'left');
  const cw = 280;
  const gap = 12;
  for (let i = 0; i < 3; i++) {
    const quest = state.quests[i];
    const x = q.x + i * (cw + gap);
    const y = q.y + 20;
    rr(ctx, x, y, cw, 152, 12);
    ctx.fillStyle = '#fff6da';
    ctx.fill();
    ctx.strokeStyle = '#c9a35a';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!quest) continue;
    text(ctx, '📜', x + 20, y + 26, 20, '#5a3d16', 'bold', 'left');
    // Wrap the quest text to two lines if needed.
    const words = quest.text.split(' ');
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 20) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    text(ctx, line1, x + 44, y + 22, 17, '#3a2a10', 'bold', 'left');
    if (line2) text(ctx, line2, x + 44, y + 44, 17, '#3a2a10', 'bold', 'left');
    // Progress bar.
    const pct = Math.min(1, quest.progress / quest.target);
    rr(ctx, x + 16, y + 74, cw - 32, 18, 9);
    ctx.fillStyle = '#e8dcc0';
    ctx.fill();
    rr(ctx, x + 16, y + 74, (cw - 32) * pct, 18, 9);
    ctx.fillStyle = pct >= 1 ? '#5da244' : '#e8b93b';
    ctx.fill();
    text(ctx, `${Math.min(quest.progress, quest.target)} / ${quest.target}`, x + cw / 2, y + 84, 13, '#3a2a10');
    text(ctx, `Reward +${quest.reward} coins`, x + cw / 2, y + 122, 16, '#8a6a1e');
    if (quest.done) text(ctx, '✓ DONE', x + cw - 16, y + 24, 14, '#3a7a2e', 'bold', 'right');
  }
}

function drawFooter(ctx, state) {
  const f = LAYOUT.footer;
  text(ctx, 'Keys: 1–9 tools · B shop · N sleep · P pause · M sound · WASD move · Space use tool', f.x + W / 2 - 24, f.y + 18, 14, '#3a2a10', 'bold');
  text(ctx, `Sound ${state.sound ? 'on' : 'off'} (M) · Best day: ${state.bestDay} coins`, f.x + W / 2 - 24, f.y + 44, 14, '#3a2a10');
  text(ctx, 'Golden Acres · a farming game for make.fun', f.x + W / 2 - 24, f.y + 70, 14, '#5a3d16');
}

// ---- overlays ----------------------------------------------------------------

function drawShop(ctx, state) {
  ctx.fillStyle = 'rgba(20, 20, 30, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = 90, y = 150, w = 720, h = 900;
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = '#fff6da';
  ctx.fill();
  ctx.strokeStyle = '#c9a35a';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '🛒 SHOP', x + w / 2, y + 40, 30, '#5a3d16');
  text(ctx, `Coins: ${state.coins}`, x + w / 2, y + 76, 20, '#8a6a1e');
  text(ctx, 'SEEDS', x + 30, y + 116, 16, '#5a3d16', 'bold', 'left');
  let sy = y + 140;
  for (const id of CROP_ORDER) {
    const c = CROPS[id];
    rr(ctx, x + 30, sy, w - 60, 56, 10);
    ctx.fillStyle = '#f6e8c8';
    ctx.fill();
    toolIcon(ctx, `seed:${id}`, x + 62, sy + 28, 36);
    text(ctx, `${c.name} seed`, x + 92, sy + 28, 18, '#3a2a10', 'bold', 'left');
    text(ctx, `owned ${state.seeds[id]}`, x + 330, sy + 28, 15, '#8a6a3a', 'bold', 'left');
    const afford = state.coins >= c.seedPrice;
    rr(ctx, x + w - 160, sy + 8, 120, 40, 10);
    ctx.fillStyle = afford ? '#5da244' : '#b0a890';
    ctx.fill();
    text(ctx, `Buy ${c.seedPrice}¢`, x + w - 100, sy + 29, 16, '#ffffff');
    sy += 66;
  }
  text(ctx, 'UPGRADES', x + 30, sy + 16, 16, '#5a3d16', 'bold', 'left');
  sy += 44;
  for (const id of UPGRADE_ORDER) {
    const u = UPGRADES[id];
    const owned = id === 'fertilizer' ? state.upgrades.fertilizer > 0 : state.upgrades[id];
    rr(ctx, x + 30, sy, w - 60, 56, 10);
    ctx.fillStyle = '#f6e8c8';
    ctx.fill();
    text(ctx, u.name, x + 46, sy + 18, 18, '#3a2a10', 'bold', 'left');
    text(ctx, u.desc, x + 46, sy + 40, 14, '#8a6a3a', 'bold', 'left');
    if (owned && id !== 'fertilizer') {
      text(ctx, 'OWNED ✓', x + w - 100, sy + 28, 16, '#3a7a2e', 'bold');
    } else {
      const afford = state.coins >= u.price;
      rr(ctx, x + w - 160, sy + 8, 120, 40, 10);
      ctx.fillStyle = afford ? '#5da244' : '#b0a890';
      ctx.fill();
      text(ctx, `Buy ${u.price}¢`, x + w - 100, sy + 29, 16, '#ffffff');
    }
    sy += 66;
  }
  // Close button.
  rr(ctx, x + w - 62, y + 16, 44, 44, 10);
  ctx.fillStyle = '#d84040';
  ctx.fill();
  text(ctx, '✕', x + w - 40, y + 39, 22, '#ffffff');
  text(ctx, 'Click an item to buy · B or ✕ to close', x + w / 2, y + h - 24, 15, '#8a6a3a');
}

export function shopHitZones(state) {
  // Rects the shop uses, for click handling and tests. Mirrors drawShop.
  const x = 90, y = 150, w = 720;
  const zones = { close: { x: x + w - 62, y: y + 16, w: 44, h: 44 }, seeds: {}, upgrades: {} };
  let sy = y + 140;
  for (const id of CROP_ORDER) {
    zones.seeds[id] = { x: x + w - 160, y: sy + 8, w: 120, h: 40 };
    sy += 66;
  }
  sy += 44;
  for (const id of UPGRADE_ORDER) {
    zones.upgrades[id] = { x: x + w - 160, y: sy + 8, w: 120, h: 40 };
    sy += 66;
  }
  return zones;
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(20, 30, 16, 0.72)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, '✳ GOLDEN ACRES ✳', W / 2, 300, 54, '#ffe9a8');
  text(ctx, 'Till · Plant · Water · Harvest across four seasons', W / 2, 360, 22, '#fff6da');
  const lines = [
    'Hoe the wild grass, plant seeds, keep them watered,',
    'and harvest ripe crops for coins. Crops pay double',
    'in their favourite season — and a Golden crop pays 5×.',
    '',
    'Watch out for the crow. Finish quests for bonus coins.',
    'Buy sprinklers, a golden hoe and more in the shop.',
    '',
    'Keys: 1–9 tools · B shop · N sleep · P pause · M sound',
    'WASD move the farmer · Space use the tool · Click works too.',
  ];
  lines.forEach((ln, i) => text(ctx, ln, W / 2, 430 + i * 34, 19, '#fff6da', 'bold'));
  text(ctx, `Best day: ${state.bestDay} coins`, W / 2, 760, 20, '#ffe9a8');
  // Start button.
  rr(ctx, W / 2 - 150, 800, 300, 72, 16);
  ctx.fillStyle = '#5da244';
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '▶ START FARMING', W / 2, 838, 26, '#ffffff');
  text(ctx, 'Click to start', W / 2, 910, 17, '#fff6da');
}

function drawSummary(ctx, state) {
  ctx.fillStyle = 'rgba(20, 20, 30, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = 150, y = 300, w = 600, h = 560;
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = '#fff6da';
  ctx.fill();
  ctx.strokeStyle = '#c9a35a';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, `Day ${state.day} complete!`, x + w / 2, y + 52, 32, '#5a3d16');
  const s = state.dayStats;
  const rows = [
    ['Crops harvested', `${s.harvested}`],
    ['Coins earned', `+${s.earned}`],
    ['Quests completed', `${s.quests}`],
    ['Golden crops', `${s.golden}`],
    ['Crows shooed', `${s.crows}`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 120 + i * 52;
    text(ctx, label, x + 50, ry, 22, '#5a3d16', 'bold', 'left');
    text(ctx, value, x + w - 50, ry, 22, '#8a6a1e', 'bold', 'right');
  });
  text(ctx, `Total coins: ${state.coins}`, x + w / 2, y + 410, 22, '#5a3d16');
  rr(ctx, x + w / 2 - 130, y + 440, 260, 64, 14);
  ctx.fillStyle = '#5da244';
  ctx.fill();
  text(ctx, 'NEXT DAY ▶', x + w / 2, y + 473, 24, '#ffffff');
}

export function summaryButtonRect() {
  return { x: 150 + 300 - 130, y: 300 + 440, w: 260, h: 64 };
}

export function titleButtonRect() {
  return { x: W / 2 - 150, y: 800, w: 300, h: 72 };
}

function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(20, 20, 30, 0.5)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, '❚❚ PAUSED', W / 2, H / 2, 44, '#ffffff');
  text(ctx, 'Press P to resume', W / 2, H / 2 + 50, 20, '#fff6da');
}
