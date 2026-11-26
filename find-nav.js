const fs = require('fs');
const path = require('path');

console.log('=== 1. Conteúdo do src/navigation/index.tsx (primeiras 60 linhas) ===\n');
const navFile = 'src/navigation/index.tsx';
if (fs.existsSync(navFile)) {
  const lines = fs.readFileSync(navFile, 'utf8').split('\n');
  lines.slice(0, 60).forEach((line, i) => {
    console.log(`${(i+1).toString().padStart(3)}: ${line}`);
  });
}

console.log('\n=== 2. Buscando NavigationContainer em todos os arquivos .tsx/.ts ===\n');
function searchInDir(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.git') {
      results.push(...searchInDir(fullPath));
    } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts'))) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('NavigationContainer')) {
        const lines = content.split('\n');
        lines.forEach((line, i) => {
          if (line.includes('NavigationContainer')) {
            results.push({ file: fullPath, line: i + 1, content: line.trim() });
          }
        });
      }
    }
  }
  return results;
}

const results = searchInDir('src');
if (results.length === 0) {
  console.log('❌ NavigationContainer não encontrado em nenhum arquivo de src/');
} else {
  results.forEach(r => {
    console.log(`📍 ${r.file}:${r.line}`);
    console.log(`   ${r.content}\n`);
  });
}
