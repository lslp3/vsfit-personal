const fs = require('fs');
const path = require('path');

const RED = '#E8112D';

// ---------- Logo.tsx (selo vermelho + raio + halter = identidade da sua logo) ----------
const logoCode = [
  "import React from 'react';",
  "import { View, StyleSheet } from 'react-native';",
  "import { Ionicons } from '@expo/vector-icons';",
  "import { C } from '../theme';",
  "",
  "export default function Logo({ size = 40 }: { size?: number }) {",
  "  return (",
  "    <View style={[s.seal, { width: size, height: size, borderRadius: size * 0.28 }]}>",
  "      <Ionicons name=\"barbell\" size={size * 0.62} color=\"rgba(255,255,255,0.35)\" style={s.bar} />",
  "      <Ionicons name=\"flash\" size={size * 0.52} color=\"#fff\" style={s.flash} />",
  "    </View>",
  "  );",
  "}",
  "",
  "const s = StyleSheet.create({",
  "  seal: { backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },",
  "  bar: { position: 'absolute' },",
  "  flash: {},",
  "});",
  ""
].join('\n');
fs.mkdirSync('src/components', { recursive: true });
fs.writeFileSync('src/components/Logo.tsx', logoCode, 'utf8');
console.log('✅ src/components/Logo.tsx criado');

// ---------- helpers ----------
function relToLogo(file) {
  // file ex: 'src/screens/coach/Builder.tsx' -> '../../components/Logo'
  const dir = path.dirname(file);
  const depth = dir.split(/[\\/]/).length - 1; // src/... ; dir 'src' => depth 1
  const up = dir === 'src' ? '.' : '..'.repeat(depth - 1) + '/..';
  // simpler: compute relative from dir to 'src/components'
  const parts = dir.split(/[\\/]/);
  let rel = '';
  if (parts[0] === 'src') {
    const inner = parts.slice(1).length; // number of folders under src
    rel = (inner === 0 ? '.' : '..'.repeat(inner)) + '/components/Logo';
  } else {
    rel = './src/components/Logo';
  }
  return rel;
}

function processFile(file, isJson, isHtml) {
  let c = fs.readFileSync(file, 'utf8');
  const before = c;

  if (isJson) {
    c = c.replace(/"name"\s*:\s*"[^"]*"/, '"name": "vsfit-personal"');
    c = c.replace(/"displayName"\s*:\s*"[^"]*"/, '"displayName": "VSFiT Personal"');
  }
  // identificadores técnicos primeiro
  c = c.split('forja://').join('vsfit://');
  c = c.split('forja.app').join('vsfit.app');
  c = c.split('forja-dados').join('vsfit-dados');
  // marca
  c = c.replace(/FORJA/g, 'VSFiT Personal');
  c = c.replace(/Forja\b/g, 'VSFiT');
  // cor primária laranja -> vermelho da logo (no theme.ts)
  if (file.replace(/\\/g,'/').endsWith('src/theme.ts')) {
    c = c.replace(/(orange:\s*)(['"])(#[0-9A-Fa-f]{3,8})\2/g, (m,pre,q)=>pre+q+RED+q);
  }
  // substituir selo antigo (View.mark + Ionicons flash) por <Logo />
  c = c.replace(/<View style=\{[^{}]*mark[^{}]*\}><Ionicons name="flash"[^>]*\/><\/View>/g, '<Logo size={28} />');
  c = c.replace(/<View style=\{[^{}]*\}><Ionicons name="flash"[^>]*\/><\/View>/g, '<Logo size={26} />');

  // injetar import do Logo onde for usado
  if (c.includes('<Logo') && !c.includes('components/Logo')) {
    const imp = "import Logo from '" + relToLogo(file) + "';";
    c = c.replace(/^(import[^\n]*\n)/m, '$1' + imp + '\n');
  }

  if (c !== before) {
    fs.writeFileSync(file, c, 'utf8');
    return true;
  }
  return false;
}

// ---------- varrer arquivos ----------
const targets = [];
(function walk(dir){
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(e.name)) targets.push(p);
  }
})('src');
for (const f of ['App.tsx','app.json','index.html']) if (fs.existsSync(f)) targets.push(f);

let changed = 0;
for (const f of targets) {
  const isJson = f.endsWith('.json');
  const isHtml = f.endsWith('.html');
  if (processFile(f, isJson, isHtml)) { changed++; console.log('   ✏️  ' + f); }
}
console.log('\n🎉 Rebrand aplicado em ' + changed + ' arquivo(s). Cor primária -> ' + RED);
