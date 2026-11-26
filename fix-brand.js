const fs = require('fs');

// 1. Corrigir a cor no theme.ts (Laranja -> Vermelho da logo)
const themePath = 'src/theme.ts';
if (fs.existsSync(themePath)) {
  let theme = fs.readFileSync(themePath, 'utf8');
  // Substitui a cor laranja primária pelo vermelho da logo
  theme = theme.replace(/orange:\s*['"]#[0-9A-Fa-f]{6}['"]/g, "orange: '#E8112D'");
  // Garante que tons de laranja também fiquem vermelhos se houver
  theme = theme.replace(/orangeLight:\s*['"]#[0-9A-Fa-f]{6}['"]/g, "orangeLight: '#FF4D6D'");
  fs.writeFileSync(themePath, theme, 'utf8');
  console.log('✅ Cores do theme.ts atualizadas para vermelho');
}

// 2. Aumentar a logo na tela de Login (Auth.tsx)
const authPath = 'src/screens/Auth.tsx';
if (fs.existsSync(authPath)) {
  let auth = fs.readFileSync(authPath, 'utf8');
  // Aumenta o tamanho do Logo de 28/40 para 80
  auth = auth.replace(/<Logo size=\{\d+\} \/>/g, '<Logo size={80} />');
  fs.writeFileSync(authPath, auth, 'utf8');
  console.log('✅ Logo na tela de Login aumentada para size={80}');
}

// 3. Ajustar a logo no Header (navigation/index.tsx)
const navPath = 'src/navigation/index.tsx';
if (fs.existsSync(navPath)) {
  let nav = fs.readFileSync(navPath, 'utf8');
  // Ajusta o tamanho no header para ficar proporcional
  nav = nav.replace(/<Logo size=\{\d+\} \/>/g, '<Logo size={32} />');
  fs.writeFileSync(navPath, nav, 'utf8');
  console.log('✅ Logo no Header ajustada para size={32}');
}
