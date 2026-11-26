const fs = require('fs');

// 1. Criar navigationRef.ts
const navRefContent = `import { createNavigationContainerRef, CommonActions } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

export function navigate(name, params) {
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  }
}

export function goBack() {
  if (navigationRef.isReady() && navigationRef.canGoBack()) {
    navigationRef.goBack();
  }
}
`;
fs.writeFileSync('src/navigationRef.ts', navRefContent, 'utf8');
console.log('✅ src/navigationRef.ts criado');

// 2. Atualizar ModalHost.tsx
const modalPath = 'src/modals/ModalHost.tsx';
if (fs.existsSync(modalPath)) {
  let modalContent = fs.readFileSync(modalPath, 'utf8');
  
  // Adicionar import do navigate
  if (!modalContent.includes("import { navigate } from '../navigationRef'")) {
    modalContent = modalContent.replace(
      "import { toast } from '../state/uiStore';",
      "import { toast } from '../state/uiStore';\nimport { navigate } from '../navigationRef';"
    );
  }
  
  // Remover useNavigation do StudentDetail
  modalContent = modalContent.replace(/const nav = useNavigation<any>\(\);/g, '// Navegação global usada');
  
  // Substituir nav.navigate por navigate
  modalContent = modalContent.replace(/nav\.navigate\(/g, 'navigate(');
  
  fs.writeFileSync(modalPath, modalContent, 'utf8');
  console.log('✅ ModalHost.tsx atualizado');
} else {
  console.log('❌ ModalHost.tsx não encontrado');
}

// 3. Atualizar navigation/index.ts
const navPath = 'src/navigation/index.ts';
if (fs.existsSync(navPath)) {
  let navContent = fs.readFileSync(navPath, 'utf8');
  
  // Adicionar import
  if (!navContent.includes("import { navigationRef } from '../navigationRef'")) {
    navContent = "import { navigationRef } from '../navigationRef';\n" + navContent;
  }
  
  // Adicionar ref ao NavigationContainer
  navContent = navContent.replace(/<NavigationContainer>/g, '<NavigationContainer ref={navigationRef}>');
  
  fs.writeFileSync(navPath, navContent, 'utf8');
  console.log('✅ navigation/index.ts atualizado com navigationRef');
} else {
  console.log('❌ navigation/index.ts não encontrado');
}

console.log('\n🎉 Correção de navegação concluída!');
