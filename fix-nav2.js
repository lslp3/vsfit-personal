const fs = require('fs');
const path = require('path');

// Lista de caminhos possíveis para o arquivo de navegação
const possiblePaths = [
  'src/navigation/index.ts',
  'src/navigation/index.tsx',
  'src/navigation.ts',
  'src/navigation.tsx',
  'src/AppNavigator.ts',
  'src/AppNavigator.tsx',
  'src/navigator/index.ts',
  'src/navigator/index.tsx',
  'src/navigation/MainNavigator.ts',
  'src/navigation/MainNavigator.tsx',
];

let foundPath = null;
for (const p of possiblePaths) {
  if (fs.existsSync(p)) {
    foundPath = p;
    break;
  }
}

if (!foundPath) {
  console.log('❌ Nenhum arquivo de navegação encontrado nos caminhos esperados.');
  console.log('Por favor, me informe o caminho exato do arquivo que contém <NavigationContainer>');
  process.exit(1);
}

console.log('✅ Arquivo de navegação encontrado: ' + foundPath);

let content = fs.readFileSync(foundPath, 'utf8');

// Adicionar import
if (!content.includes("import { navigationRef } from")) {
  // Tenta adicionar no topo do arquivo, após os imports existentes
  const importStatement = "import { navigationRef } from '../navigationRef';\n";
  content = importStatement + content;
  console.log('✅ Import de navigationRef adicionado');
} else {
  console.log('ℹ️  Import de navigationRef já existe');
}

// Adicionar ref ao NavigationContainer
if (content.includes('<NavigationContainer>') && !content.includes('ref={navigationRef}')) {
  content = content.replace(/<NavigationContainer>/g, '<NavigationContainer ref={navigationRef}>');
  console.log('✅ ref={navigationRef} adicionado ao NavigationContainer');
} else if (content.includes('ref={navigationRef}')) {
  console.log('ℹ️  ref={navigationRef} já existe no NavigationContainer');
} else {
  console.log('⚠️  <NavigationContainer> não encontrado no arquivo. Verifique manualmente.');
}

fs.writeFileSync(foundPath, content, 'utf8');
console.log('🎉 Arquivo de navegação atualizado com sucesso!');
