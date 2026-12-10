// Golden Acres — canvas renderer. All art is drawn with canvas shapes:
// no images, no network, nothing copied. Palette shifts with the season
// and the time of day; motion is transform/opacity-style canvas work with
// ease-out pops (Emil Kowalski rules: entrances from scale ~0.95, never
// from nothing, durations short, transform-only where it matters).

import { CROPS, CROP_IDS } from "./config.js";

export const W = 900;
export const H = 720;
export const PLOT = { x0: 41, y0: 120, cell: 128, gap: 10 };
export const WELL = { x: 852, y: 52, r: 26 };

export const PALETTES = {
  Spring: { skyTop: "#8fd4ff", skyBot: "#e9f9ff", grass: "#7ec850", grassDark: "#68b23e", soil: "#8a5a33", soilWet: "#6e4a28", leaf: "#4da63a" },
  Summer: { skyTop: "#6ec2f2", skyBot: "#dff6ff", grass: "#69b844", grassDark: "#55a038", soil: "#7d5230", soilWet: "#6b4a2a", leaf: "#3f9c33" },
  Autumn: { skyTop: "#ffc98a", skyBot: "#fff3d6", grass: "#c98f3d", grassDark: "#b57a2e", soil: "#6e4a2c", soilWet: "#5d3f26", leaf: "#c96a2e" },
  Winter: { skyTop: "#bcd9ef", skyBot: "#f2f7fb", grass: "#dfe9ef", grassDark: "#c9d8e2", soil: "#5d4630", soilWet: "#4e3a26", leaf: "#7fae8e" },
};

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(h1, h2, t) {
  const a = hexRgb(h1), b = hexRgb(h2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

export function plotCenter(col, row) {
  return {
    x: PLOT.x0 + col * (PLOT.cell + PLOT.gap) + PLOT.cell / 2,
    y: PLOT.y0 + row * (PLOT.cell + PLOT.gap) + PLOT.cell / 2,
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, game, t) {
  const pal = PALETTES[game.season];
  const p = game.dayProgress; // 0..1 through the day
  const dusk = p > 0.62 ? (p - 0.62) / 0.38 : 0;
  const top = mix(pal.skyTop, "#ff9e5e", dusk * 0.55);
  const bot = mix(pal.skyBot, "#ffd9a0", dusk * 0.55);
  const g = ctx.createLinearGradient(0, 0, 0, 116);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 116);

  // Sun arcs across the sky; moon takes over at the very end of the day.
  const sunX = 90 + p * 720;
  const sunY = 88 - Math.sin(p * Math.PI) * 52;
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#ffd76a";
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffcf3f";
  ctx.beginPath(); ctx.arc(sunX, sunY, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff3b0";
  ctx.beginPath(); ctx.arc(sunX - 5, sunY - 5, 9, 0, Math.PI * 2); ctx.fill();

  // Drifting clouds.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const c of game.clouds) {
    const cx = ((c.x + t * c.speed) % (W + 220)) - 110;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, 34, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 24, c.y + 4, 24, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24, c.y + 5, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rain streaks on rainy days.
  if (game.weather === "Rainy") {
    ctx.strokeStyle = "rgba(120,170,220,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 40; i++) {
      const rx = (i * 97 + t * 260) % W;
      const ry = (i * 53 + t * 420) % 116;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 13);
    }
    ctx.stroke();
  }

  // Stars + moon as night falls (dayProgress > 0.65).
  if (p > 0.65) {
    const night = (p - 0.65) / 0.35;
    ctx.save();
    ctx.globalAlpha = night * 0.9;
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 24; i++) {
      const sx = (i * 167 + 53) % W, sy = 8 + ((i * 89 + 31) % 72);
      const tw = 0.6 + 0.4 * Math.sin(t * 2 + i * 1.7);
      ctx.globalAlpha = night * 0.9 * tw;
      ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = night;
    ctx.fillStyle = "#f4f1de";
    ctx.beginPath(); ctx.arc(800, 42, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(200,200,180,0.5)";
    ctx.beginPath(); ctx.arc(794, 38, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(806, 48, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawField(ctx, game, t) {
  const pal = PALETTES[game.season];
  // Grass base.
  ctx.fillStyle = pal.grass;
  ctx.fillRect(0, 110, W, H - 110);
  // Mowing stripes.
  ctx.fillStyle = pal.grassDark;
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) ctx.fillRect(0, 110 + i * 112, W, 56);
  }
  // Fence along the top of the field.
  ctx.fillStyle = "#a9804f";
  ctx.fillRect(0, 108, W, 6);
  for (let x = 20; x < W; x += 90) {
    ctx.fillRect(x, 96, 8, 22);
  }
  // Decorative tree, left edge.
  ctx.fillStyle = "#7a4a26";
  ctx.fillRect(14, 560, 14, 60);
  ctx.fillStyle = pal.leaf;
  ctx.beginPath(); ctx.arc(21, 545, 34, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(48, 562, 24, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-2, 566, 22, 0, Math.PI * 2); ctx.fill();
  // Flowers, right edge.
  const flowers = ["#ff8fb0", "#ffd23f", "#ffffff"];
  for (let i = 0; i < 5; i++) {
    const fx = 872, fy = 420 + i * 44;
    ctx.fillStyle = "#3f9c33";
    ctx.fillRect(fx - 1, fy, 2, 14);
    ctx.fillStyle = flowers[i % 3];
    ctx.beginPath(); ctx.arc(fx, fy - 2, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Sprinkler posts (upgrade): brass heads that spray arcs over the field.
  if (game.upgrades && game.upgrades.sprinkler) {
    for (const sx of [26, 874]) {
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(sx - 4, 122, 8, 16);
      ctx.beginPath(); ctx.arc(sx, 120, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(140,200,255,0.7)";
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.35 + Math.sin(t * 1.5 + sx) * 0.08;
        const dx = sx + Math.cos(a) * 26, dy = 118 + Math.sin(a) * 26;
        ctx.beginPath(); ctx.arc(dx, dy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawPlot(ctx, game, plot, col, row, t) {
  const pal = PALETTES[game.season];
  const x = PLOT.x0 + col * (PLOT.cell + PLOT.gap);
  const y = PLOT.y0 + row * (PLOT.cell + PLOT.gap);
  const cx = x + PLOT.cell / 2;
  const cy = y + PLOT.cell / 2;

  if (!plot.tilled) {
    // Wild grass plot: soft green with tufts.
    rr(ctx, x, y, PLOT.cell, PLOT.cell, 14);
    ctx.fillStyle = mix(pal.grass, "#ffffff", 0.08);
    ctx.fill();
    ctx.strokeStyle = pal.grassDark;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const gx = x + 18 + i * 22, gy = y + 30 + (i % 2) * 44;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 12);
      ctx.moveTo(gx, gy); ctx.lineTo(gx + 4, gy - 13);
      ctx.stroke();
    }
    return;
  }

  // Tilled soil.
  rr(ctx, x, y, PLOT.cell, PLOT.cell, 14);
  ctx.fillStyle = plot.watered ? pal.soilWet : pal.soil;
  ctx.fill();
  // Furrows.
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let fy = y + 26; fy < y + PLOT.cell - 8; fy += 26) {
    ctx.moveTo(x + 10, fy); ctx.lineTo(x + PLOT.cell - 10, fy);
  }
  ctx.stroke();

  if (plot.watered) {
    ctx.fillStyle = "rgba(140,200,255,0.25)";
    rr(ctx, x + 6, y + 6, PLOT.cell - 12, PLOT.cell - 12, 10);
    ctx.fill();
  }
  if (game.season === "Winter" && plot.tilled) {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    rr(ctx, x + 4, y + 4, PLOT.cell - 8, 18, 8);
    ctx.fill();
  }

  if (plot.crop) {
    const stage = plot.stage;
    const pop = plot.pop || 0; // ease-out pop on stage change, 0..1
    // Continuous growth: the crop visibly swells as it ages within its stage.
    const growFrac = Math.max(0, Math.min(1, plot.age / CROPS[plot.crop].grow));
    const s = 0.88 + 0.12 * growFrac + 0.06 * pop;
    ctx.save();
    ctx.translate(cx, cy + 18);
    ctx.scale(s, s);
    drawCrop(ctx, plot.crop, stage, plot.golden, t);
    ctx.restore();
    if (plot.golden && stage < 3) {
      // Golden crops sparkle at every stage, not just when ripe.
      ctx.fillStyle = "#ffd23f";
      for (let i = 0; i < 2; i++) {
        const a = t * 2 + i * 3.1;
        const sx = cx + Math.cos(a) * 30, sy = cy - 14 + Math.sin(a) * 18;
        ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (stage === 3) {
      // Mature: soft glow ring + sparkle so it is easy to spot.
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 3 + col + row);
      ctx.strokeStyle = plot.golden ? "#ffd23f" : "#fff3b0";
      ctx.lineWidth = 3;
      rr(ctx, x + 4, y + 4, PLOT.cell - 8, PLOT.cell - 8, 12);
      ctx.stroke();
      ctx.restore();
      if (plot.golden) {
        ctx.fillStyle = "#ffd23f";
        for (let i = 0; i < 3; i++) {
          const a = t * 2 + i * 2.1;
          const sx = cx + Math.cos(a) * 34, sy = cy - 20 + Math.sin(a) * 22;
          ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
}

function drawCrop(ctx, cropId, stage, golden, t) {
  const sway = Math.sin(t * 1.6 + stage) * 1.5;
  ctx.strokeStyle = "#3f9c33";
  ctx.fillStyle = "#3f9c33";
  ctx.lineWidth = 3;
  if (cropId === "wheat") {
    const h = [0, 16, 30, 44][stage];
    ctx.strokeStyle = stage === 3 ? "#e8b64c" : "#58b368";
    ctx.lineWidth = 3;
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(dx, 0);
      ctx.quadraticCurveTo(dx + sway, -h / 2, dx + sway * 1.4, -h);
      ctx.stroke();
    }
    if (stage >= 2) {
      ctx.fillStyle = stage === 3 ? "#f2c14e" : "#8fd07a";
      for (const dx of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.ellipse(dx + sway * 1.4, -h - 6, 4, 9, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (cropId === "carrot") {
    const leaves = [0, 2, 3, 4][stage];
    for (let i = 0; i < leaves; i++) {
      const a = -0.5 + i * 0.35;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.sin(a) * 16, -14 - i * 2, Math.sin(a) * 22, -26 - i * 2);
      ctx.stroke();
    }
    if (stage === 3) {
      ctx.fillStyle = "#e07830";
      ctx.beginPath(); ctx.arc(0, -2, 9, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cropId === "tomato") {
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sway, -18, sway, -30); ctx.stroke();
    if (stage >= 2) {
      ctx.fillStyle = "#4da63a";
      ctx.beginPath(); ctx.ellipse(-10, -16, 12, 6, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(10, -22, 12, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    }
    if (stage === 3) {
      ctx.fillStyle = "#d93b2b";
      for (const [dx, dy] of [[-8, -26], [8, -30], [0, -18]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ff7a5c";
        ctx.beginPath(); ctx.arc(dx - 2, dy - 2, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d93b2b";
      }
    }
  } else if (cropId === "strawberry") {
    if (stage >= 1) {
      ctx.fillStyle = "#3f9c33";
      ctx.beginPath(); ctx.ellipse(0, -8, 20 - stage * 2, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-12, -4, 12, 8, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(12, -4, 12, 8, 0.3, 0, Math.PI * 2); ctx.fill();
    }
    if (stage === 3) {
      ctx.fillStyle = "#e84a6f";
      for (const [dx, dy] of [[-10, -12], [8, -14], [0, -6]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath(); ctx.arc(dx - 2, dy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e84a6f";
      }
    }
  } else if (cropId === "pumpkin") {
    if (stage >= 1) {
      ctx.fillStyle = "#4da63a";
      for (let i = 0; i < 3 + stage; i++) {
        const a = (i / (3 + stage)) * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * 14, -6 + Math.sin(a) * 6, 11, 6, a, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (stage === 3) {
      ctx.fillStyle = "#ef7d1a";
      ctx.beginPath(); ctx.ellipse(0, -4, 26, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#d95f0e";
      ctx.lineWidth = 2;
      for (const dx of [-10, 0, 10]) {
        ctx.beginPath(); ctx.ellipse(dx, -4, 6, 18, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath(); ctx.arc(-8, -12, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (stage === 0) {
    // Seed: three tiny dots in the soil.
    ctx.fillStyle = "#f5e6c8";
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath(); ctx.arc(dx, -2, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWell(ctx, game, t) {
  const empty = game.canLeft === 0;
  ctx.save();
  if (empty) {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
  }
  ctx.fillStyle = "#9a9a9a";
  ctx.beginPath(); ctx.arc(WELL.x, WELL.y, WELL.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#5f8fdb";
  ctx.beginPath(); ctx.arc(WELL.x, WELL.y, WELL.r - 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.ellipse(WELL.x - 6, WELL.y - 6, 8, 4, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(WELL.x - 24, WELL.y - 30, 6, 26);
  ctx.fillRect(WELL.x + 18, WELL.y - 30, 6, 26);
  ctx.fillStyle = "#b5462e";
  ctx.beginPath(); ctx.moveTo(WELL.x - 30, WELL.y - 28); ctx.lineTo(WELL.x + 30, WELL.y - 28); ctx.lineTo(WELL.x, WELL.y - 44); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (empty) {
    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WELL — click to refill", WELL.x - 40, WELL.y + 46);
  }
}

function drawFarmer(ctx, game, t) {
  const f = game.farmer;
  const bob = f.moving ? Math.abs(Math.sin(t * 10)) * 3 : Math.sin(t * 2) * 1;
  const x = f.x, y = f.y - bob;
  ctx.save();
  ctx.translate(x, y);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Boots + overalls.
  ctx.fillStyle = "#5b3a1e";
  ctx.fillRect(-11, 14, 9, 10); ctx.fillRect(3, 14, 9, 10);
  ctx.fillStyle = "#3f6fd1";
  rr(ctx, -12, -4, 24, 20, 5); ctx.fill();
  ctx.fillStyle = "#d94f3d";
  rr(ctx, -12, -4, 24, 8, 4); ctx.fill();
  // Head + straw hat.
  ctx.fillStyle = "#ffcf9e";
  ctx.beginPath(); ctx.arc(0, -12, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath(); ctx.ellipse(0, -18, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -20, 10, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#b5462e";
  ctx.fillRect(-10, -22, 20, 3);
  // Eyes.
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(-4, -12, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(4, -12, 1.6, 0, Math.PI * 2); ctx.fill();
  // Tool in hand (right side).
  const tool = game.tool;
  ctx.save();
  ctx.translate(16, 2);
  ctx.rotate(f.facing === "left" ? 0.5 : -0.4);
  if (tool === "hoe") {
    ctx.strokeStyle = "#8a5a33"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -14); ctx.stroke();
    ctx.fillStyle = "#b9c4cc";
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -10); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
  } else if (tool === "water") {
    ctx.fillStyle = "#5f8fdb";
    rr(ctx, -7, -8, 15, 13, 3); ctx.fill();
    ctx.fillStyle = "#7fb2f0";
    ctx.fillRect(8, -4, 9, 3);
  } else if (tool === "harvest") {
    ctx.strokeStyle = "#a9804f"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 2, 9, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#e8b64c";
    ctx.beginPath(); ctx.arc(-4, 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e84a6f";
    ctx.beginPath(); ctx.arc(4, 4, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    // Seeds: a little pouch.
    ctx.fillStyle = "#e8d9a8";
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8fd07a";
    ctx.beginPath(); ctx.arc(-3, -3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -3, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawCrow(ctx, game, t) {
  const c = game.crow;
  if (!c) return;
  const flap = Math.sin(t * 14) * 0.5;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = "#22242a";
  ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(12, -8, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath(); ctx.moveTo(18, -9); ctx.lineTo(26, -6); ctx.lineTo(18, -5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(13, -10, 2, 0, Math.PI * 2); ctx.fill();
  // Flapping wing.
  ctx.save();
  ctx.rotate(-0.5 - flap);
  ctx.fillStyle = "#33363e";
  ctx.beginPath(); ctx.ellipse(-6, -10, 13, 5, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // "!" bubble.
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(24, -26, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#d93b2b";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("!", 24, -21);
  ctx.restore();
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    if (p.kind === "text") {
      ctx.fillStyle = p.color || "#ffd23f";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 3;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.kind === "coin") {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#b8860b";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === "drop") {
      ctx.fillStyle = "#7fb2f0";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === "spark") {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = p.color || "#8fd07a";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

export function draw(ctx, game, t) {
  drawSky(ctx, game, t);
  drawField(ctx, game, t);
  for (let row = 0; row < game.plots.length; row++) {
    for (let col = 0; col < game.plots[row].length; col++) {
      drawPlot(ctx, game, game.plots[row][col], col, row, t);
    }
  }
  drawWell(ctx, game, t);
  drawFarmer(ctx, game, t);
  drawCrow(ctx, game, t);
  drawParticles(ctx, game);
  // Dusk vignette late in the day.
  const p = game.dayProgress;
  if (p > 0.8) {
    ctx.fillStyle = `rgba(40,20,80,${(p - 0.8) * 1.1})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let lastQuestSig = "";
// DOM HUD: called when state changes (cheap — only writes changed text).
export function renderHud(game, els) {
  els.coins.textContent = game.coins.toLocaleString("en-US");
  els.day.textContent = `Day ${game.day}`;
  els.season.textContent = `${game.season} · ${game.weather}`;
  els.can.textContent = `💧 ${game.canLeft}/${game.canMax}`;
  const mins = Math.floor(game.dayProgress * 24 * 60);
  const hh = 6 + Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");
  els.clock.textContent = `${String(hh).padStart(2, "0")}:${mm}`;
  els.dayFill.style.width = `${Math.round(game.dayProgress * 100)}%`;
  for (const id of CROP_IDS) {
    els.seeds[id].textContent = game.seeds[id];
    els.harvest[id].textContent = game.harvested[id];
  }
  // Quest board: rebuild only when the quest state changes.
  if (els.questList) {
    const sig = game.quests.map((q) => `${q.id}:${Math.floor(q.progress)}/${q.target}:${q.done ? 1 : 0}`).join("|");
    if (sig !== lastQuestSig) {
      lastQuestSig = sig;
      els.questList.innerHTML = game.quests.map((q) => {
        const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
        return `<div class="quest-chip${q.done ? " done" : ""}">` +
          `<span class="q-text">${q.done ? "✓ " : "📜 "}${q.text}</span>` +
          `<span class="q-bar"><span style="width:${pct}%"></span></span>` +
          `<span class="q-prog">${Math.min(q.progress, q.target)}/${q.target} · +${q.reward}c</span></div>`;
      }).join("");
    }
  }
}
