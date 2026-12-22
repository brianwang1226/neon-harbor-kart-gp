// render.js — pseudo-3D road renderer, kart and scenery drawing, HUD,
// minimap and the title / countdown / results screens. Canvas 2D only.

import { SEG_LEN, ROAD_W, PALETTE } from './track.js';
import { ITEMS } from './items.js';

export const W = 1280, H = 800;
const CAM_H = 1150;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 110;
const FOG_DENSITY = 4.2;

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function fogAlpha(distRatio) {
  return 1 - Math.exp(-FOG_DENSITY * distRatio * distRatio);
}

export function drawSky(ctx, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun with a warm halo, low over the harbour.
  const sunX = W * 0.78 - (skyOffset % W) * 0.15, sunY = H * 0.30;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,214,140,0.95)');
  halo.addColorStop(0.25, 'rgba(255,170,90,0.45)');
  halo.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();

  // Clouds drifting with parallax.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 271 - skyOffset * 22) % (W + 320) + W + 320) % (W + 320) - 160;
    const cy = 52 + (i % 3) * 46 + Math.sin(time * 0.2 + i) * 4;
    cloud(ctx, cx, cy, 0.7 + (i % 4) * 0.22);
  }

  // Far headland + harbour town silhouette.
  ctx.fillStyle = '#3d4e8f';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.52);
  for (let x = 0; x <= W; x += 64) {
    const y = H * 0.52 - 46 - Math.sin((x + hillOffset * 60) * 0.004) * 38
      - Math.sin((x + hillOffset * 60) * 0.013) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H * 0.62); ctx.lineTo(0, H * 0.62);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e3c74';
  for (let i = 0; i < 26; i++) {
    const bx = ((i * 173 - hillOffset * 130) % (W + 200) + W + 200) % (W + 200) - 100;
    const bh = 26 + (i * 37) % 52;
    ctx.fillRect(bx, H * 0.565 - bh, 34 + (i % 3) * 12, bh);
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    if (i % 2 === 0) ctx.fillRect(bx + 8, H * 0.565 - bh + 10, 6, 8);
    ctx.fillStyle = '#2e3c74';
  }
  // Sea band between town and grass.
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(0, H * 0.565, W, H * 0.05);
  ctx.fillStyle = PALETTE.seaLight;
  for (let i = 0; i < 18; i++) {
    const sx = ((i * 149 - hillOffset * 200 + time * 26) % (W + 120) + W + 120) % (W + 120) - 60;
    ctx.fillRect(sx, H * 0.575 + (i % 3) * 11, 34, 3);
  }
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 38 * s, y + 6 * s, 38 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 40 * s, y + 6 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSegment(ctx, x1, y1, w1, x2, y2, w2, colorBand, startLine) {
  const grass = colorBand ? PALETTE.grassB : PALETTE.grassA;
  const sand = colorBand ? PALETTE.sandB : PALETTE.sandA;
  const road = startLine ? '#e8e8e8' : (colorBand ? PALETTE.roadB : PALETTE.roadA);
  const rumble = colorBand ? PALETTE.rumbleB : PALETTE.rumbleA;
  ctx.fillStyle = grass; ctx.fillRect(0, y2, W, y1 - y2);
  // Sandy shoulder between grass and rumble strip.
  poly(ctx, x1 - w1 * 1.32, y1, x1 + w1 * 1.32, y1, x2 + w2 * 1.32, y2, x2 - w2 * 1.32, y2, sand);
  const r1 = w1 * 1.14, r2 = w2 * 1.14;
  poly(ctx, x1 - r1, y1, x1 + r1, y1, x2 + r2, y2, x2 - r2, y2, rumble);
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, road);
  if (startLine) {
    // Chequered start/finish line.
    const cells = 10;
    for (let i = 0; i < cells; i++) {
      if ((i + colorBand) % 2 === 0) continue;
      const a1 = x1 - w1 + (2 * w1 * i) / cells, b1 = x1 - w1 + (2 * w1 * (i + 1)) / cells;
      const a2 = x2 - w2 + (2 * w2 * i) / cells, b2 = x2 - w2 + (2 * w2 * (i + 1)) / cells;
      poly(ctx, a1, y1, b1, y1, b2, y2, a2, y2, '#22223b');
    }
  } else if (colorBand === 0) {
    const lw1 = w1 * 0.018, lw2 = w2 * 0.018;
    for (const laneX of [-1 / 3, 1 / 3]) {
      poly(ctx, x1 + w1 * laneX - lw1, y1, x1 + w1 * laneX + lw1, y1,
        x2 + w2 * laneX + lw2, y2, x2 + w2 * laneX - lw2, y2, PALETTE.lane);
    }
  }
}

// --- scenery sprites (drawn, no image files) -------------------------------

function drawPalm(ctx, x, y, s) {
  ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = Math.max(1, s * 7); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 12, y - s * 70, x + s * 30, y - s * 118); ctx.stroke();
  ctx.strokeStyle = '#1e8a5a'; ctx.lineWidth = Math.max(1, s * 6);
  for (let i = 0; i < 6; i++) {
    const a = -0.4 - i * 0.5;
    ctx.beginPath(); ctx.moveTo(x + s * 30, y - s * 118);
    ctx.quadraticCurveTo(x + s * 30 + Math.cos(a) * s * 52, y - s * 118 + Math.sin(a) * s * 40 - s * 18,
      x + s * 30 + Math.cos(a) * s * 84, y - s * 118 + Math.sin(a) * s * 62 + s * 22);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4423';
  ctx.beginPath(); ctx.arc(x + s * 24, y - s * 112, s * 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + s * 38, y - s * 110, s * 6, 0, Math.PI * 2); ctx.fill();
}

function drawLamp(ctx, x, y, s, time) {
  ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = Math.max(1, s * 5);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 130); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y - s * 138, 2, x, y - s * 138, s * 46);
  glow.addColorStop(0, 'rgba(255,224,150,0.95)');
  glow.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 48, y - s * 186, s * 96, s * 96);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y - s * 138, s * 10, 0, Math.PI * 2); ctx.fill();
}

function drawSign(ctx, x, y, s) {
  ctx.fillStyle = '#5a4632'; ctx.fillRect(x - s * 4, y - s * 74, s * 8, s * 74);
  ctx.fillStyle = '#e63946';
  roundRect(ctx, x - s * 44, y - s * 118, s * 88, s * 48, s * 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${Math.max(6, s * 30)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('›››', x, y - s * 93);
}

function drawCrate(ctx, x, y, s) {
  ctx.fillStyle = '#b07d4f'; ctx.fillRect(x - s * 34, y - s * 58, s * 68, s * 58);
  ctx.strokeStyle = '#7c5527'; ctx.lineWidth = Math.max(1, s * 5);
  ctx.strokeRect(x - s * 34, y - s * 58, s * 68, s * 58);
  ctx.beginPath();
  ctx.moveTo(x - s * 34, y - s * 58); ctx.lineTo(x + s * 34, y);
  ctx.moveTo(x + s * 34, y - s * 58); ctx.lineTo(x - s * 34, y);
  ctx.stroke();
}

function drawStall(ctx, x, y, s) {
  ctx.fillStyle = '#7c5527'; ctx.fillRect(x - s * 52, y - s * 52, s * 104, s * 52);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1de' : '#e63946';
    ctx.beginPath();
    ctx.moveTo(x - s * 62 + i * s * 25, y - s * 52);
    ctx.lineTo(x - s * 50 + i * s * 25, y - s * 92);
    ctx.lineTo(x - s * 25 + i * s * 25, y - s * 92);
    ctx.lineTo(x - s * 37 + i * s * 25, y - s * 52);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.arc(x - s * 40 + i * s * 16, y - s * 34, s * 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBoat(ctx, x, y, s, time) {
  const bob = Math.sin(time * 1.4 + x * 0.01) * s * 4;
  ctx.fillStyle = '#8d3b3b';
  ctx.beginPath();
  ctx.moveTo(x - s * 52, y + bob); ctx.lineTo(x + s * 52, y + bob);
  ctx.lineTo(x + s * 34, y + s * 22 + bob); ctx.lineTo(x - s * 34, y + s * 22 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = Math.max(1, s * 4);
  ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x, y - s * 96 + bob); ctx.stroke();
  ctx.fillStyle = '#f4f1de';
  ctx.beginPath();
  ctx.moveTo(x + s * 4, y - s * 94 + bob); ctx.lineTo(x + s * 4, y - s * 8 + bob);
  ctx.lineTo(x + s * 48, y - s * 8 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(x - s * 4, y - s * 84 + bob); ctx.lineTo(x - s * 4, y - s * 10 + bob);
  ctx.lineTo(x - s * 38, y - s * 10 + bob); ctx.closePath(); ctx.fill();
}

function drawLighthouse(ctx, x, y, s, time) {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e63946' : '#f4f1de';
    const wBot = s * (44 - i * 4), wTop = s * (40 - i * 4);
    poly(ctx, x - wBot, y - i * s * 52, x + wBot, y - i * s * 52,
      x + wTop, y - (i + 1) * s * 52, x - wTop, y - (i + 1) * s * 52, ctx.fillStyle);
  }
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(x - s * 26, y - s * 292, s * 52, s * 34);
  const beam = 0.35 + 0.3 * Math.sin(time * 0.9);
  ctx.fillStyle = `rgba(255,240,170,${beam})`;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 275);
  ctx.lineTo(x + s * 340, y - s * 330);
  ctx.lineTo(x + s * 340, y - s * 215);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y - s * 275, s * 13, 0, Math.PI * 2); ctx.fill();
}

function drawGantry(ctx, x, y, s, roadHalfW) {
  const postW = Math.max(3, s * 16), top = y - s * 300;
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(x - roadHalfW - postW, top, postW, y - top);
  ctx.fillRect(x + roadHalfW, top, postW, y - top);
  ctx.fillStyle = '#e63946';
  ctx.fillRect(x - roadHalfW - postW, top, roadHalfW * 2 + postW * 2, s * 74);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#22223b' : '#f4f1de';
    const cw = (roadHalfW * 2 + postW * 2) / 16;
    ctx.fillRect(x - roadHalfW - postW + i * cw, top, cw, s * 20);
  }
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${Math.max(8, s * 40)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('NEON HARBOR GP', x, top + s * 48);
}

function drawSprite(ctx, kind, x, y, s, time, roadHalfW) {
  if (s <= 0.004) return;
  switch (kind) {
    case 'palm': drawPalm(ctx, x, y, s); break;
    case 'lamp': drawLamp(ctx, x, y, s, time); break;
    case 'sign': drawSign(ctx, x, y, s); break;
    case 'crate': drawCrate(ctx, x, y, s); break;
    case 'stall': drawStall(ctx, x, y, s); break;
    case 'boat': drawBoat(ctx, x, y, s, time); break;
    case 'lighthouse': drawLighthouse(ctx, x, y, s, time); break;
    case 'gantry': drawGantry(ctx, x, y, s, roadHalfW); break;
  }
}

// --- karts -----------------------------------------------------------------

export function drawKart(ctx, racer, x, y, s, steer, time) {
  // s = overall scale; kart is ~150 units wide at s=1.
  const spinAngle = racer.spin > 0 ? (1.15 - racer.spin) * Math.PI * 4 : 0;
  ctx.save();
  ctx.translate(x, y);
  // Shadow
  ctx.fillStyle = 'rgba(10,10,30,0.32)';
  ctx.beginPath(); ctx.ellipse(0, s * 6, s * 82, s * 16, 0, 0, Math.PI * 2); ctx.fill();
  if (racer.boost > 0) {
    // Boost flames
    const fl = s * (46 + Math.sin(time * 40 + x) * 14);
    ctx.fillStyle = 'rgba(255,140,0,0.85)';
    ctx.beginPath();
    ctx.moveTo(-s * 30, -s * 16); ctx.lineTo(-s * 8, -s * 16); ctx.lineTo(-s * 19, -s * 16 + fl);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 8, -s * 16); ctx.lineTo(s * 30, -s * 16); ctx.lineTo(s * 19, -s * 16 + fl);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,120,0.9)';
    ctx.beginPath();
    ctx.moveTo(-s * 26, -s * 16); ctx.lineTo(-s * 12, -s * 16); ctx.lineTo(-s * 19, -s * 16 + fl * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 12, -s * 16); ctx.lineTo(s * 26, -s * 16); ctx.lineTo(s * 19, -s * 16 + fl * 0.6);
    ctx.closePath(); ctx.fill();
  }
  ctx.rotate(Math.sin(spinAngle) * 0.5 + steer * 0.06);
  const squash = 1 - Math.abs(Math.sin(spinAngle)) * 0.35;
  ctx.scale(squash, 1);
  // Rear wheels
  ctx.fillStyle = '#1b1b2a';
  roundRect(ctx, -s * 80, -s * 52, s * 30, s * 52, s * 9); ctx.fill();
  roundRect(ctx, s * 50, -s * 52, s * 30, s * 52, s * 9); ctx.fill();
  ctx.fillStyle = '#3d405b';
  ctx.beginPath(); ctx.arc(-s * 65, -s * 22, s * 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 65, -s * 22, s * 10, 0, Math.PI * 2); ctx.fill();
  // Front wheels (peek out)
  ctx.fillStyle = '#1b1b2a';
  roundRect(ctx, -s * 66, -s * 78, s * 20, s * 34, s * 7); ctx.fill();
  roundRect(ctx, s * 46, -s * 78, s * 20, s * 34, s * 7); ctx.fill();
  // Body
  ctx.fillStyle = racer.body;
  roundRect(ctx, -s * 58, -s * 74, s * 116, s * 62, s * 16); ctx.fill();
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -s * 58, -s * 40, s * 116, s * 16, s * 7); ctx.fill();
  // Nose cone
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.moveTo(-s * 34, -s * 74); ctx.lineTo(s * 34, -s * 74);
  ctx.lineTo(s * 18, -s * 104); ctx.lineTo(-s * 18, -s * 104);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-s * 7, -s * 104, s * 14, s * 30);
  // Spoiler
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(-s * 52, -s * 96, s * 10, s * 26);
  ctx.fillRect(s * 42, -s * 96, s * 10, s * 26);
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -s * 66, -s * 112, s * 132, s * 18, s * 8); ctx.fill();
  // Seat + driver
  ctx.fillStyle = '#2b2d42';
  roundRect(ctx, -s * 30, -s * 96, s * 60, s * 40, s * 12); ctx.fill();
  ctx.fillStyle = racer.body;
  roundRect(ctx, -s * 24, -s * 104, s * 48, s * 34, s * 12); ctx.fill();
  // Arms to the wheel
  ctx.strokeStyle = racer.body; ctx.lineWidth = Math.max(1, s * 11); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 20, -s * 92); ctx.lineTo(-s * 30 + steer * s * 8, -s * 72); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 20, -s * 92); ctx.lineTo(s * 30 + steer * s * 8, -s * 72); ctx.stroke();
  // Helmet
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(0, -s * 122, s * 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.arc(0, -s * 122, s * 27, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = '#22223b';
  roundRect(ctx, -s * 20, -s * 130, s * 40, s * 13, s * 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-s * 15, -s * 128, s * 12, s * 4);
  ctx.restore();

  if (racer.shield > 0) {
    ctx.strokeStyle = 'rgba(120,220,255,0.85)';
    ctx.lineWidth = Math.max(1.5, s * 5);
    ctx.fillStyle = 'rgba(120,220,255,0.16)';
    ctx.beginPath(); ctx.arc(x, y - s * 62, s * 96, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  if (racer.spin > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `900 ${Math.max(9, s * 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * 2.1;
      ctx.fillText('★', x + Math.cos(a) * s * 52, y - s * 158 + Math.sin(a) * s * 12);
    }
  }
}

function drawItemBox(ctx, x, y, s, time) {
  const bob = Math.sin(time * 3.2 + x * 0.02) * s * 10;
  const cy = y - s * 64 + bob;
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, s * 74);
  glow.addColorStop(0, 'rgba(255,209,102,0.75)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 76, cy - s * 76, s * 152, s * 152);
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(Math.sin(time * 2.2 + x * 0.01) * 0.16);
  const g = ctx.createLinearGradient(-s * 34, -s * 34, s * 34, s * 34);
  g.addColorStop(0, '#ffe29a'); g.addColorStop(0.5, '#ffb703'); g.addColorStop(1, '#fb8500');
  ctx.fillStyle = g;
  roundRect(ctx, -s * 34, -s * 34, s * 68, s * 68, s * 12); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = Math.max(1, s * 4);
  roundRect(ctx, -s * 34, -s * 34, s * 68, s * 68, s * 12); ctx.stroke();
  ctx.fillStyle = '#7c2d12';
  ctx.font = `900 ${Math.max(8, s * 44)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 3);
  ctx.restore();
}

function drawBoostPad(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(0,229,255,0.5)';
  ctx.beginPath();
  ctx.moveTo(x - w, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w * 0.72, y - h); ctx.lineTo(x - w * 0.72, y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 2; i++) {
    const yy = y - h * (0.22 + i * 0.4), ww = w * (0.62 - i * 0.12);
    ctx.beginPath();
    ctx.moveTo(x - ww, yy); ctx.lineTo(x, yy - h * 0.26); ctx.lineTo(x + ww, yy);
    ctx.lineTo(x + ww, yy + h * 0.1); ctx.lineTo(x, yy - h * 0.15); ctx.lineTo(x - ww, yy + h * 0.1);
    ctx.closePath(); ctx.fill();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- main road render --------------------------------------------------------

export function renderRace(ctx, game) {
  const { track, player, racers, hazards, time } = game;
  drawSky(ctx, game.skyOffset, game.hillOffset, time);

  const distMod = ((player.dist % track.length) + track.length) % track.length;
  const baseIdx = Math.floor(distMod / SEG_LEN);
  const basePct = (distMod % SEG_LEN) / SEG_LEN;
  const playerSeg = track.segments[baseIdx % track.count];
  const playerY = playerSeg.p1.world.y +
    (playerSeg.p2.world.y - playerSeg.p1.world.y) * basePct;
  const maxY = H;
  let x = 0, dx = -(playerSeg.curve * basePct);
  const camZ = distMod - PLAYER_Z;

  // Project the visible strip.
  const visible = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const idx = baseIdx + n;
    const seg = track.segments[((idx % track.count) + track.count) % track.count];
    seg.looped = idx >= track.count;
    seg.fog = fogAlpha(n / DRAW_DIST);
    seg.clip = maxY;
    const zOff = seg.looped ? track.length : 0;
    project(seg.p1, player.offset * ROAD_W - x, playerY + CAM_H, camZ - zOff);
    project(seg.p2, player.offset * ROAD_W - x - dx, playerY + CAM_H, camZ - zOff);
    x += dx; dx += seg.curve;
    seg.screenX = x; // accumulated curve offset for sprite placement
    visible.push(seg);
  }

  // Paint near to far, tracking the horizon clip: each nearer segment
  // raises the clip line, so hills hide the road behind them.
  let clipY = H;
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = visible[n];
    seg.clip = clipY;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y ||
        seg.p2.screen.y >= clipY) {
      continue;
    }
    drawSegment(ctx,
      seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w,
      seg.color, seg.startLine);
    clipY = seg.p1.screen.y;
  }

  // Sprites, boxes, pads, hazards and rival karts, far to near.
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = visible[n];
    if (seg.p1.camera.z <= CAM_DEPTH) continue;
    const scale = seg.p1.screen.scale;
    const spriteScale = scale * 1500;
    for (const pad of seg.pads) {
      const px = seg.p1.screen.x + scale * pad.offset * ROAD_W * W / 2;
      drawBoostPad(ctx, px, seg.p1.screen.y, seg.p1.screen.w * 0.3,
        Math.max(2, seg.p1.screen.y - seg.p2.screen.y) * 2.2);
    }
    for (const spr of seg.sprites) {
      const sx = seg.p1.screen.x + scale * spr.offset * ROAD_W * W / 2;
      if (sx < -420 || sx > W + 420) continue;
      drawSprite(ctx, spr.kind, sx, seg.p1.screen.y, spriteScale * spr.scale, time,
        seg.p1.screen.w);
    }
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      const bx = seg.p1.screen.x + scale * box.offset * ROAD_W * W / 2;
      drawItemBox(ctx, bx, seg.p1.screen.y, spriteScale * 1.5, time);
    }
    // Hazards on this segment.
    for (const hz of hazards) {
      const hzIdx = ((Math.floor(hz.dist / SEG_LEN) % track.count) + track.count) % track.count;
      if (hzIdx !== seg.index) continue;
      const hx = seg.p1.screen.x + scale * hz.offset * ROAD_W * W / 2;
      if (hz.kind === 'oil') {
        ctx.fillStyle = 'rgba(20,16,40,0.82)';
        ctx.beginPath();
        ctx.ellipse(hx, seg.p1.screen.y - spriteScale * 4,
          spriteScale * 52, spriteScale * 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(140,120,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(hx - spriteScale * 14, seg.p1.screen.y - spriteScale * 8,
          spriteScale * 20, spriteScale * 6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const cy = seg.p1.screen.y - spriteScale * 46;
        const glow = ctx.createRadialGradient(hx, cy, 1, hx, cy, spriteScale * 60);
        glow.addColorStop(0, 'rgba(255,240,200,0.95)');
        glow.addColorStop(0.4, 'rgba(255,150,60,0.7)');
        glow.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(hx - spriteScale * 62, cy - spriteScale * 62,
          spriteScale * 124, spriteScale * 124);
        ctx.fillStyle = '#fff3d6';
        ctx.font = `${Math.max(8, spriteScale * 52)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✦', hx, cy);
      }
    }
    // Rival karts on this segment.
    for (const r of racers) {
      if (r.isPlayer) continue;
      const rIdx = ((Math.floor(r.dist / SEG_LEN) % track.count) + track.count) % track.count;
      if (rIdx !== seg.index) continue;
      const gap = r.dist - player.dist;
      if (gap < -600 || gap > DRAW_DIST * SEG_LEN) continue;
      const pct = ((r.dist % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
      const kx = seg.p1.screen.x + (seg.p2.screen.x - seg.p1.screen.x) * pct +
        scale * r.offset * ROAD_W * W / 2;
      const ky = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * pct;
      const ks = spriteScale * 0.72;
      if (ks > 0.02 && kx > -260 && kx < W + 260) {
        drawKart(ctx, r, kx, ky, ks, 0, time);
        if (ks > 0.34) {
          ctx.font = `800 ${Math.max(10, ks * 26)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(10,12,40,0.55)';
          const label = r.name;
          const tw = ctx.measureText(label).width;
          roundRect(ctx, kx - tw / 2 - 8, ky - ks * 196, tw + 16, ks * 36, 8); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.fillText(label, kx, ky - ks * 178);
        }
      }
    }
    // Distance fog wash.
    if (seg.fog > 0.03 && seg.p1.screen.y > seg.p2.screen.y) {
      ctx.fillStyle = `rgba(247,178,103,${(seg.fog * 0.55).toFixed(3)})`;
      ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }

  // Player kart, bottom centre, leaning with steering and drift.
  const bounce = Math.abs(player.speed) > 400
    ? Math.sin(time * 26) * Math.min(3, player.speed / 4200) : 0;
  const playerScale = 1.28;
  const playerX = W / 2 + game.steerVisual * 26;
  const playerScreenY = H - 38 + bounce;
  if (game.drifting && player.speed > 5000) {
    // Drift sparks at the rear wheels.
    ctx.fillStyle = game.driftCharge > 0.85 ? '#4cc9f0' : '#ffd166';
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const px = playerX + side * 92 + (Math.random() - 0.5) * 30;
      const py = playerScreenY - 8 - Math.random() * 22;
      ctx.beginPath(); ctx.arc(px, py, 2.6 + Math.random() * 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawKart(ctx, player, playerX, playerScreenY, playerScale, game.steerVisual, time);
  if (player.boost > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const lx = (i * 197 + (time * 900) % 197) % W;
      const ly = 120 + ((i * 131) % 520);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 46); ctx.stroke();
    }
  }
}

// --- HUD ---------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,18,48,0.62)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawHud(ctx, game) {
  const { player } = game;
  ctx.textBaseline = 'middle';

  // Lap + position, top left.
  panel(ctx, 22, 20, 252, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`LAP ${game.lap}/${game.totalLaps}`, 40, 52);
  ctx.fillStyle = '#fff';
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(`POS ${game.position} / 8`, 40, 94);

  // Race clock + best lap, top centre.
  panel(ctx, W / 2 - 118, 20, 236, 66);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(formatTime(game.raceTime), W / 2, 46);
  ctx.fillStyle = '#a8dadc';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`BEST ${formatTime(game.bestLap)}`, W / 2, 72);

  // Item slot, top right.
  panel(ctx, W - 274, 20, 252, 96);
  ctx.textAlign = 'center';
  if (game.roulette > 0) {
    const names = Object.keys(ITEMS);
    const flash = ITEMS[names[Math.floor(game.time * 14) % names.length]];
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(flash.icon, W - 148, 56);
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText('ROLLING…', W - 148, 96);
  } else if (game.heldItem) {
    const item = ITEMS[game.heldItem];
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(item.icon, W - 148, 54);
    ctx.fillStyle = '#fff';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText(item.label, W - 148, 94);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText('? ITEM ?', W - 148, 58);
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('drive through a gold box', W - 148, 92);
  }

  // Speedometer, bottom right.
  const kmh = Math.round(Math.abs(player.speed) / 12600 * 148);
  panel(ctx, W - 238, H - 118, 216, 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = player.boost > 0 ? '#ffd166' : '#fff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 130, H - 84);
  ctx.fillStyle = '#a8dadc';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('km/h', W - 130, H - 44);

  // Drift meter, bottom centre-left.
  if (game.drifting || game.driftCharge > 0.02) {
    panel(ctx, 22, H - 118, 216, 96);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillText('DRIFT', 40, H - 92);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, 40, H - 68, 180, 18, 9); ctx.fill();
    ctx.fillStyle = game.driftCharge > 0.85 ? '#4cc9f0' : '#ffd166';
    roundRect(ctx, 40, H - 68, 180 * Math.min(1, game.driftCharge), 18, 9); ctx.fill();
    ctx.fillStyle = '#a8dadc';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(game.driftCharge > 0.85 ? 'release for BOOST!' : 'hold the slide…', 40, H - 38);
  }

  drawMinimap(ctx, game);

  // Centre banner messages (lap, final lap, item hits).
  if (game.banner && game.bannerT > 0) {
    const a = Math.min(1, game.bannerT);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(16,18,48,0.85)';
    ctx.strokeText(game.banner, W / 2, 196);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(game.banner, W / 2, 196);
    ctx.restore();
  }
}

function drawMinimap(ctx, game) {
  const pts = game.minimap;
  const mx = 22, my = 140, mw = 196, mh = 196;
  panel(ctx, mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = mx + 18 + p.x * (mw - 36), py = my + 18 + p.y * (mh - 36);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#4a4e69'; ctx.lineWidth = 3.4; ctx.stroke();
  for (const r of game.racers) {
    const frac = ((r.dist % game.track.length) + game.track.length) % game.track.length
      / game.track.length;
    const p = pts[Math.floor(frac * pts.length) % pts.length];
    const px = mx + 18 + p.x * (mw - 36), py = my + 18 + p.y * (mh - 36);
    ctx.fillStyle = r.body;
    ctx.strokeStyle = r.isPlayer ? '#fff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = r.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(px, py, r.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NEON HARBOR', mx + 16, my + mh - 16);
}

// --- screens -----------------------------------------------------------------

export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(12,14,44,0.42)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(12,14,44,0.9)';
  ctx.strokeText('NEON HARBOR', W / 2, 168);
  const g = ctx.createLinearGradient(0, 110, 0, 230);
  g.addColorStop(0, '#ffe29a'); g.addColorStop(0.55, '#ffb703'); g.addColorStop(1, '#fb8500');
  ctx.fillStyle = g;
  ctx.fillText('NEON HARBOR', W / 2, 168);
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.strokeText('KART GP', W / 2, 248);
  ctx.fillStyle = '#4cc9f0';
  ctx.fillText('KART GP', W / 2, 248);
  ctx.fillStyle = '#fff';
  ctx.font = '700 27px system-ui, sans-serif';
  ctx.fillText('8 karts · 3 laps · items, drifts and a harbour shortcut', W / 2, 312);

  panel(ctx, W / 2 - 330, 356, 660, 218);
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillStyle = '#e8f6ff';
  const lines = [
    '↑ / W  accelerate        ↓ / S  brake & reverse',
    '← → / A D  steer          SHIFT  drift (release = boost)',
    'SPACE / E  use item       P  pause       M  mute',
    'Gold ? boxes give items — comebacks for the back,',
    'defence for the leader. Cyan pads are the fast line.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 392 + i * 38));

  const pulse = 0.72 + Math.sin(game.time * 4) * 0.28;
  ctx.save(); ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE', W / 2, 648);
  ctx.restore();
}

export function drawCountdown(ctx, game) {
  const n = Math.ceil(game.countdown);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 170px system-ui, sans-serif';
  ctx.lineWidth = 18; ctx.strokeStyle = 'rgba(12,14,44,0.9)';
  const label = game.countdown > 0 ? String(Math.min(3, n)) : 'GO!';
  ctx.strokeText(label, W / 2, 300);
  ctx.fillStyle = game.countdown > 0 ? '#ffd166' : '#80ed99';
  ctx.fillText(label, W / 2, 300);
  // Start lights
  for (let i = 0; i < 3; i++) {
    const lit = game.countdown <= 3 - i;
    ctx.fillStyle = lit ? (game.countdown <= 0 ? '#80ed99' : '#e63946') : 'rgba(20,20,40,0.7)';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W / 2 - 84 + i * 84, 150, 30, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(12,14,44,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(12,14,44,0.9)';
  const title = game.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(game.position)}`;
  ctx.strokeText(title, W / 2, 118);
  ctx.fillStyle = game.position === 1 ? '#ffd166' : '#fff';
  ctx.fillText(title, W / 2, 118);
  ctx.font = '700 27px system-ui, sans-serif';
  ctx.fillStyle = '#a8dadc';
  ctx.fillText(`Your time ${formatTime(game.finishTime)} · best lap ${formatTime(game.bestLap)}`,
    W / 2, 176);

  panel(ctx, W / 2 - 300, 212, 600, 8 * 54 + 30);
  game.standings.forEach((r, i) => {
    const y = 252 + i * 54;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      roundRect(ctx, W / 2 - 282, y - 24, 564, 48, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(`${i + 1}.`, W / 2 - 262, y);
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(W / 2 - 196, y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(r.name, W / 2 - 164, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a8dadc';
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillText(r.finished ? formatTime(r.finishTime) : 'racing…', W / 2 + 262, y);
  });

  const pulse = 0.72 + Math.sin(game.time * 4) * 0.28;
  ctx.save(); ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', W / 2, 736);
  ctx.restore();
  drawConfetti(ctx, game);
}

function drawConfetti(ctx, game) {
  const colors = ['#ffd166', '#ef476f', '#4cc9f0', '#80ed99', '#f15bb5'];
  for (let i = 0; i < 90; i++) {
    const seed = i * 137.5;
    const x = (seed * 7 + game.time * (30 + (i % 5) * 14)) % W;
    const y = (seed * 3 + game.time * (90 + (i % 7) * 22)) % H;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(game.time * 3 + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
