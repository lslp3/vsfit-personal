const fs = require('fs');
const path = 'src/navigation/index.tsx';

let content = fs.readFileSync(path, 'utf8');

// 1. Garantir que o import existe
if (!content.includes("import { navigationRef } from '../navigationRef'")) {
  content = "import { navigationRef } from '../navigationRef';\n" + content;
}

// 2. Adicionar ref={navigationRef} na tag de abertura do NavigationContainer
// O regex pega <NavigationContainer seguido de espaço ou > e insere a ref
content = content.replace(/<NavigationContainer(\s|>)/g, '<NavigationContainer ref={navigationRef}$1');

fs.writeFileSync(path, content, 'utf8');
console.log('✅ NavigationContainer atualizado com ref={navigationRef}');
