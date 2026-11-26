#!/usr/bin/env node
/**
 * FORJA · upload de mídia via fetch nativo (sem @supabase/supabase-js).
 * Node 18+ · funciona no Node 24.
 *
 * node scripts/upload-media.mjs --folder "..."                 -> dry-run
 * node scripts/upload-media.mjs --folder "..." --rename        -> renomeia local
 * node scripts/upload-media.mjs --folder "..." --upload        -> sobe pro bucket
 * node scripts/upload-media.mjs --folder "..." --upload --csv ".../resultado.csv"
 * Flags: --bucket exercise-videos --concurrency 4 --limit 20 --no-skip
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };

const FOLDER = path.resolve(opt('folder', process.cwd()));
const BUCKET = opt('bucket', 'exercise-videos');
const CONCURRENCY = Math.max(1, Math.min(12, parseInt(opt('concurrency', '4'), 10) || 4));
const LIMIT = parseInt(opt('limit', '0'), 10) || 0;
const CSV_PATH = opt('csv', '');
const DO_RENAME = flag('rename');
const DO_UPLOAD = flag('upload');
const SKIP_EXISTING = !flag('no-skip');
const DRY = !DO_RENAME && !DO_UPLOAD;

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.avi', '.mkv']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const MIME = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.avi': 'video/x-msvideo', '.mkv': 'video/x-matroska', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };

async function loadEnv() {
  const out = { ...process.env };
  for (const file of ['.env', '.env.local']) {
    try {
      const txt = await fs.readFile(path.resolve(process.cwd(), file), 'utf8');
      for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
        if (!m) continue;
        let v = m[2].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        if (!out[m[1]]) out[m[1]] = v;
      }
    } catch {}
  }
  return out;
}

function slugify(input) {
  let s = String(input).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ºª°]/g, '').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/đ/g, 'd').replace(/ł/g, 'l').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > 110) s = s.slice(0, 110).replace(/-+$/g, '');
  return s;
}
const splitExt = (f) => { const ext = path.extname(f).toLowerCase(); return { base: f.slice(0, f.length - ext.length), ext }; };
const leadingId = (b) => { const m = b.match(/^\s*(\d{2,6})/); return m ? m[1].padStart(4, '0') : null; };
const displayName = (b) => b.replace(/^\s*\d{2,6}\s*[-–—_.)]*\s*/, '').replace(/\s+/g, ' ').trim() || b.trim();

async function walk(dir, root = dir, acc = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) await walk(abs, root, acc); else acc.push({ abs, rel: path.relative(root, abs) });
  }
  return acc;
}

async function collect() {
  const all = await walk(FOLDER);
  const used = new Map(); const items = [];
  for (const f of all) {
    const { base, ext } = splitExt(path.basename(f.abs));
    const kind = VIDEO_EXT.has(ext) ? 'video' : IMAGE_EXT.has(ext) ? 'image' : null;
    if (!kind) continue;
    const id = leadingId(base); const name = displayName(base);
    let slug = slugify(base) || slugify(name) || 'arquivo-' + (items.length + 1);
    const probe = (kind === 'video' ? 'videos/' : 'images/') + slug + ext;
    const seen = used.get(probe) ?? 0; used.set(probe, seen + 1);
    if (seen > 0) slug = slug + '-' + (seen + 1);
    const key = (kind === 'video' ? 'videos/' : 'images/') + slug + ext;
    const st = await fs.stat(f.abs);
    items.push({ id: id ?? slug, name, original: path.basename(f.abs), rel: f.rel, abs: f.abs, dir: path.dirname(f.abs), ext, kind, slug, safeName: slug + ext, key, bytes: st.size, mime: MIME[ext] ?? 'application/octet-stream' });
  }
  items.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  if (!LIMIT) return items;
  const half = Math.ceil(LIMIT / 2);
  return [...items.filter((i) => i.kind === 'video').slice(0, half), ...items.filter((i) => i.kind === 'image').slice(0, half)];
}

function parseCsvLine(line, delim) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === delim && !q) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out.map((s) => s.trim());
}
async function readCsv(file) {
  try {
    const raw = await fs.readFile(path.resolve(file), 'utf8');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return null;
    const delim = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
    const head = parseCsvLine(lines[0], delim).map((h) => h.toLowerCase());
    const find = (re) => head.findIndex((h) => re.test(h));
    const iId = find(/(^id$|c[oó]digo|code|n[úu]mero|number)/);
    const iName = find(/(nome|name|exerc[ií]cio|exercise|t[ií]tulo)/);
    const iGroup = find(/(grupo|group|m[úu]sculo|muscle|categoria)/);
    const iEquip = find(/(equip|aparelho|material)/);
    if (iName < 0) return null;
    const byId = new Map(), byName = new Map();
    for (let i = 1; i < lines.length; i++) {
      const c = parseCsvLine(lines[i], delim);
      const rec = { name: c[iName] ?? '', group: iGroup >= 0 ? c[iGroup] ?? '' : '', equip: iEquip >= 0 ? c[iEquip] ?? '' : '' };
      if (iId >= 0 && c[iId]) byId.set(String(c[iId]).replace(/\D/g, '').padStart(4, '0'), rec);
      if (rec.name) byName.set(slugify(rec.name), rec);
    }
    return { byId, byName, rows: byName.size };
  } catch (e) { console.warn('! CSV ignorado: ' + e.message); return null; }
}

async function renameLocal(items) {
  const log = []; let ok = 0, same = 0, fail = 0;
  for (const it of items) {
    if (path.basename(it.abs) === it.safeName) { same++; continue; }
    try {
      let target = path.join(it.dir, it.safeName);
      try { await fs.access(target); it.safeName = it.slug + '-' + Date.now().toString(36).slice(-4) + it.ext; target = path.join(it.dir, it.safeName); } catch {}
      await fs.rename(it.abs, target);
      log.push({ de: it.abs, para: target }); it.abs = target; it.original = path.basename(target); ok++;
    } catch (e) { fail++; console.error('✗ rename ' + it.original + ': ' + e.message); }
  }
  if (log.length) await fs.writeFile(path.resolve('rename-log.json'), JSON.stringify({ at: new Date().toISOString(), log }, null, 2));
  console.log('\n📁 Renomeados: ' + ok + ' · já corretos: ' + same + ' · falhas: ' + fail);
}

/* ---- Supabase via fetch nativo (sem SDK) ---- */
let SB_URL = '', SB_KEY = '';
const sbHeaders = (extra = {}) => ({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, ...extra });
async function loadCreds() {
  const env = await loadEnv();
  SB_URL = (env.EXPO_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  SB_KEY = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || '').trim();
  if (!SB_URL || !SB_KEY) { console.error('\n✗ Faltam credenciais no .env (EXPO_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY).\n'); process.exit(1); }
}
async function ensureBucket() {
  const r = await fetch(SB_URL + '/storage/v1/bucket/' + BUCKET, { headers: sbHeaders() });
  if (r.ok) { const b = await r.json(); if (!b.public) { await fetch(SB_URL + '/storage/v1/bucket/' + BUCKET, { method: 'PUT', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ public: true }) }); console.log('🔓 Bucket marcado como público'); } return; }
  const cr = await fetch(SB_URL + '/storage/v1/bucket', { method: 'POST', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }) });
  if (!cr.ok) { const t = await cr.text(); if (!/exist/i.test(t)) throw new Error('Bucket: ' + t); }
  console.log('🪣 Bucket "' + BUCKET + '" criado (público)');
}
async function listRemote(prefix) {
  const found = new Set(); let offset = 0;
  for (;;) {
    const r = await fetch(SB_URL + '/storage/v1/object/list/' + BUCKET, { method: 'POST', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) });
    if (!r.ok) break;
    const data = await r.json();
    if (!Array.isArray(data) || !data.length) break;
    for (const o of data) if (o.id) found.add(prefix + '/' + o.name);
    if (data.length < 1000) break;
    offset += 1000;
  }
  return found;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function uploadOne(it, attempt = 1) {
  const buf = await fs.readFile(it.abs);
  const res = await fetch(SB_URL + '/storage/v1/object/' + BUCKET + '/' + it.key, { method: 'POST', headers: sbHeaders({ 'Content-Type': it.mime, 'x-upsert': 'true', 'cache-control': '31536000' }), body: buf, duplex: 'half' });
  if (res.ok) return;
  const msg = await res.text();
  const permanent = res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404;
  if (permanent || attempt >= 4) throw new Error(msg.slice(0, 200));
  await sleep(500 * 2 ** (attempt - 1) + Math.random() * 300);
  return uploadOne(it, attempt + 1);
}
async function pool(items, size, worker) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { for (;;) { const idx = i++; if (idx >= items.length) return; await worker(items[idx]); } }));
}

function buildMap(items, baseUrl, csv) {
  const byId = new Map();
  for (const it of items) {
    if (!byId.has(it.id)) byId.set(it.id, { id: it.id, name: it.name, slug: it.slug, group: '', equip: '', video: null, image: null });
    const rec = byId.get(it.id);
    const media = { file: it.original, path: it.key, url: baseUrl + '/' + BUCKET + '/' + it.key, bytes: it.bytes };
    if (it.kind === 'video') rec.video = media; else rec.image = media;
    if (!rec.name) rec.name = it.name;
    if (csv) { const hit = csv.byId.get(it.id) ?? csv.byName.get(slugify(it.name)); if (hit) { if (hit.name) rec.name = hit.name; if (hit.group) rec.group = hit.group; if (hit.equip) rec.equip = hit.equip; } }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const sqlLit = (v) => (v == null || v === '' ? 'null' : "'" + String(v).replace(/'/g, "''") + "'");
async function writeOutputs(map, baseUrl, failures) {
  await fs.writeFile(path.resolve('media-map.json'), JSON.stringify({ generatedAt: new Date().toISOString(), bucket: BUCKET, baseUrl: baseUrl + '/' + BUCKET, totals: { exercises: map.length, videos: map.filter((m) => m.video).length, images: map.filter((m) => m.image).length, failures: failures.length }, items: map }, null, 2));
  const rows = map.map((m) => [m.id, m.name, m.group, m.equip, m.slug, m.video?.url ?? '', m.image?.url ?? ''].map(csvCell).join(','));
  await fs.writeFile(path.resolve('media-map.csv'), ['id,nome,grupo,equipamento,slug,video_url,image_url', ...rows].join('\n'));
  const sql = ['-- FORJA · catálogo de mídia', 'create table if not exists exercise_media (', '  hevy_id text primary key, name text not null, muscle_group text, equipment text,', '  slug text unique, video_url text, image_url text, updated_at timestamptz default now()', ');', 'alter table exercise_media enable row level security;', 'drop policy if exists "midia publica" on exercise_media;', 'create policy "midia publica" on exercise_media for select using (true);', '', 'insert into exercise_media (hevy_id,name,muscle_group,equipment,slug,video_url,image_url) values', map.map((m) => '(' + [m.id, m.name, m.group, m.equip, m.slug, m.video?.url, m.image?.url].map(sqlLit).join(',') + ')').join(',\n'), 'on conflict (hevy_id) do update set', '  name = excluded.name,', '  muscle_group = coalesce(excluded.muscle_group, exercise_media.muscle_group),', '  equipment = coalesce(excluded.equipment, exercise_media.equipment),', '  slug = excluded.slug,', '  video_url = coalesce(excluded.video_url, exercise_media.video_url),', '  image_url = coalesce(excluded.image_url, exercise_media.image_url),', '  updated_at = now();', ''].join('\n');
  await fs.writeFile(path.resolve('exercise-media.sql'), sql);
  if (failures.length) await fs.writeFile(path.resolve('upload-failures.json'), JSON.stringify(failures, null, 2));
  console.log('\n📄 Gerados: media-map.json · media-map.csv · exercise-media.sql');
  if (failures.length) console.log('   upload-failures.json → o que falhou');
}

(async () => {
  console.log('\n⚡ FORJA · upload de mídia (fetch nativo, sem SDK)');
  console.log('   pasta: ' + FOLDER);
  console.log('   modo:  ' + (DRY ? 'DRY-RUN' : [DO_RENAME && 'rename', DO_UPLOAD && 'upload'].filter(Boolean).join(' + ')));
  let st; try { st = await fs.stat(FOLDER); } catch { console.error('\n✗ Pasta não encontrada: ' + FOLDER + '\n'); process.exit(1); }
  if (!st.isDirectory()) { console.error('\n✗ Não é uma pasta.\n'); process.exit(1); }
  const items = await collect();
  if (!items.length) { console.error('\n✗ Nenhum vídeo/imagem encontrado.\n'); process.exit(1); }
  const vids = items.filter((i) => i.kind === 'video').length;
  const imgs = items.filter((i) => i.kind === 'image').length;
  const mb = (items.reduce((a, i) => a + i.bytes, 0) / 1048576).toFixed(1);
  console.log('\n🔎 ' + items.length + ' arquivos · ' + vids + ' vídeos · ' + imgs + ' imagens · ' + mb + ' MB');
  const changed = items.filter((i) => i.original !== i.safeName);
  console.log('\n🧼 Nomes corrigidos (' + changed.length + '):');
  for (const i of changed.slice(0, 6)) console.log('   ' + i.original + '  →  ' + i.safeName);
  if (changed.length > 6) console.log('   … e mais ' + (changed.length - 6));
  const csv = CSV_PATH ? await readCsv(CSV_PATH) : null;
  if (csv) console.log('\n📊 CSV: ' + csv.rows + ' linhas');
  if (DRY) {
    const env = await loadEnv();
    const url = (env.EXPO_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || 'https://SEU-PROJETO.supabase.co').replace(/\/$/, '');
    await writeOutputs(buildMap(items, url, csv), url, []);
    console.log('\n✅ Dry-run ok. Use --rename e/ou --upload.\n'); return;
  }
  if (DO_RENAME) await renameLocal(items);
  let failures = []; let baseUrl = 'https://SEU-PROJETO.supabase.co';
  if (DO_UPLOAD) {
    await loadCreds(); baseUrl = SB_URL;
    await ensureBucket();
    let remote = new Set();
    if (SKIP_EXISTING) {
      process.stdout.write('\n☁️  Verificando o bucket… ');
      const [v, im] = await Promise.all([listRemote('videos'), listRemote('images')]);
      remote = new Set([...v, ...im]);
      console.log(remote.size + ' já existem');
    }
    const queue = items.filter((i) => !remote.has(i.key));
    const skipped = items.length - queue.length;
    console.log('\n🚀 Enviando ' + queue.length + ' · pulando ' + skipped + ' · concorrência ' + CONCURRENCY + '\n');
    let done = 0, ok = 0; const t0 = Date.now();
    await pool(queue, CONCURRENCY, async (it) => {
      try { await uploadOne(it); ok++; }
      catch (e) { failures.push({ file: it.original, key: it.key, error: e.message }); console.error('\n✗ ' + it.original + ' → ' + e.message); }
      done++;
      if (done % 10 === 0 || done === queue.length) {
        const el = (Date.now() - t0) / 1000; const eta = done ? Math.round((el / done) * (queue.length - done)) : 0;
        process.stdout.write('\r   ' + done + '/' + queue.length + ' (' + Math.round((done / queue.length) * 100) + '%) · ' + ok + ' ok · ' + failures.length + ' falhas · ~' + eta + 's   ');
      }
    });
    console.log('\n\n☁️  Upload: ' + ok + ' enviados · ' + skipped + ' pulados · ' + failures.length + ' falhas');
  }
  const map = buildMap(items, baseUrl, csv);
  await writeOutputs(map, baseUrl, failures);
  console.log('\n📦 Catálogo: ' + map.length + ' exercícios · ' + map.filter((m) => m.video && m.image).length + ' com vídeo + imagem');
  if (failures.length) { console.log('\n⚠️  Rode de novo: ele pula o que já subiu.\n'); process.exitCode = 1; }
  else console.log('\n✅ Pronto. Execute exercise-media.sql no Supabase.\n');
})().catch((e) => { console.error('\n✗ Erro fatal: ' + e.message + (e.cause ? ' | causa: ' + (e.cause.code || e.cause.message) : '') + '\n'); process.exit(1); });
