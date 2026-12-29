import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TMP_DIR = path.join(ROOT, '.tmp-tiles');
const OUT_PATH = path.join(ROOT, 'public', 'jarmi-papos-satellite.jpg');

// Zoom 16 high-res Esri World Imagery tiles framing Papos (north) + Jármi (south)
const Z = 16;
const X_LIST = [36815, 36816, 36817, 36818, 36819, 36820, 36821]; // 7 * 256 = 1792px
const Y_LIST = [22784, 22785, 22786, 22787, 22788, 22789];        // 6 * 256 = 1536px

fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });

async function downloadTile(z, x, y) {
  const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'IfiFoglaloMapBuilder/1.0' },
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
  const buf = Buffer.from(await resp.arrayBuffer());
  const filePath = path.join(TMP_DIR, `${z}_${x}_${y}.jpg`);
  fs.writeFileSync(filePath, buf);
  return filePath;
}

console.log(`Downloading ${X_LIST.length * Y_LIST.length} HD Esri World Imagery tiles (z=${Z})...`);
const tasks = [];
for (const y of Y_LIST) {
  for (const x of X_LIST) {
    tasks.push(downloadTile(Z, x, y));
  }
}
await Promise.all(tasks);

const stitchW = X_LIST.length * 256; // 1792
const stitchH = Y_LIST.length * 256; // 1536

// Crop 1792x1248 (exact 1120:780 aspect ratio) centered vertically on Papos–Jármi
const cropX = Number(process.env.CROP_X ?? 0);
const cropY = Number(process.env.CROP_Y ?? 150);
const cropW = Number(process.env.CROP_W ?? 1792);
const cropH = Number(process.env.CROP_H ?? 1248);

const psFixed = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$tmp = '${TMP_DIR.replace(/'/g, "''")}'
$out = '${OUT_PATH.replace(/'/g, "''")}'
$xs = @(${X_LIST.join(',')})
$ys = @(${Y_LIST.join(',')})

$full = [System.Drawing.Bitmap]::new(${stitchW}, ${stitchH}, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($full)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
for ($yi = 0; $yi -lt $ys.Length; $yi++) {
  for ($xi = 0; $xi -lt $xs.Length; $xi++) {
    $fp = Join-Path $tmp ("${Z}_" + $xs[$xi] + "_" + $ys[$yi] + ".jpg")
    $tile = [System.Drawing.Image]::FromFile($fp)
    $g.DrawImage($tile, $xi * 256, $yi * 256, 256, 256)
    $tile.Dispose()
  }
}
$g.Dispose()

$dst = [System.Drawing.Bitmap]::new(1120, 780, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g2 = [System.Drawing.Graphics]::FromImage($dst)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g2.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g2.DrawImage($full, [System.Drawing.Rectangle]::new(0, 0, 1120, 780), [System.Drawing.Rectangle]::new(${cropX}, ${cropY}, ${cropW}, ${cropH}), [System.Drawing.GraphicsUnit]::Pixel)
$g2.Dispose()
$full.Dispose()

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$ep = [System.Drawing.Imaging.EncoderParameters]::new(1)
$ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]88)
$dst.Save($out, $codec, $ep)
$dst.Dispose()
`;

execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psFixed], { stdio: 'inherit' });
fs.rmSync(TMP_DIR, { recursive: true, force: true });

const sz = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
console.log(`✅ Stitched HD satellite map saved to ${OUT_PATH} (${sz} KB)`);
