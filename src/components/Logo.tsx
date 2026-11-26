import React from 'react';
import { Image, StyleSheet } from 'react-native';

export default function Logo({ size = 50 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={[styles.logo, { width: size, height: size * 0.5 }]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    backgroundColor: 'transparent',
  },
});
