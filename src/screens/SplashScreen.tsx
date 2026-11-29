import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, F } from '../theme';

const LOGO = require('../../assets/logo.png');

/** Splasher VSFIT Personal: fundo profundo, logo central e entrada suave. */
export default function SplashScreen() {
  const opacity = React.useRef(new Animated.Value(0)).current;
  const scale = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1.05,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, scale]);

  return (
    <View style={ss.container}>
      <StatusBar hidden />
      <Animated.View style={[ss.content, { opacity }]}>
        <Animated.Image
          source={LOGO}
          resizeMode="contain"
          style={[ss.logo, { transform: [{ scale }] }]}
          accessibilityLabel="Logo VSFIT Personal"
        />
        <View style={ss.brandRow}>
          <Text style={ss.brandRed}>VSFIT</Text>
          <Text style={ss.brandLight}>Personal</Text>
        </View>
        <Text style={ss.slogan}>TREINOS QUE GUIAM DE VERDADE</Text>
      </Animated.View>
    </View>
  );
}

const ss = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0B0E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  logo: {
    width: 280,
    height: 140,
    marginBottom: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandRed: {
    color: '#E8112D',
    fontFamily: F.dispX,
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: 1,
  },
  brandLight: {
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 36,
    fontWeight: '400',
    marginLeft: 8,
  },
  slogan: {
    color: '#E8112D',
    fontFamily: F.bodyS,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
});
