// Run with: node generate-icons.js
// Generates PNG icons using canvas (requires node-canvas or just use the SVG approach)
// For Chrome extension we can reference SVG files directly in manifest action icons

const fs = require('fs');
const { createCanvas } = require('canvas');

function drawIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const r = size / 2;

  // Background circle
  ctx.fillStyle = '#1a1a1d';
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  // Border
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = size * 0.06;
  ctx.beginPath();
  ctx.arc(r, r, r - size * 0.04, 0, Math.PI * 2);
  ctx.stroke();

  // Clock hands
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = size * 0.07;
  ctx.lineCap = 'round';
  // Hour hand
  ctx.beginPath();
  ctx.moveTo(r, r);
  ctx.lineTo(r, r - r * 0.45);
  ctx.stroke();
  // Minute hand
  ctx.beginPath();
  ctx.moveTo(r, r);
  ctx.lineTo(r + r * 0.35, r);
  ctx.stroke();

  return canvas.toBuffer('image/png');
}

try {
  [16, 48, 128].forEach(size => {
    fs.writeFileSync(`icons/icon${size}.png`, drawIcon(size));
    console.log(`icon${size}.png created`);
  });
} catch (e) {
  console.log('node-canvas not available, using placeholder icons');
}
