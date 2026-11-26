const fs = require('fs');
const code = `import React from 'react';
import { Image, StyleSheet } from 'react-native';

export default function Logo({ size = 50 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={[styles.logo, { width: size, height: size }]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    backgroundColor: 'transparent',
  },
});
`;
fs.writeFileSync('src/components/Logo.tsx', code, 'utf8');
console.log('✅ Logo.tsx atualizado para usar assets/logo.png');
