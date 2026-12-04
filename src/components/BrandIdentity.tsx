import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { F } from '../theme';
import { useBrandTheme } from '../hooks/useBrandTheme';

export default function BrandIdentity({
  size = 28,
  textSize = 14,
  showName = true,
}: {
  size?: number;
  textSize?: number;
  showName?: boolean;
}) {
  const { brandName, brandLogoUrl, primary } = useBrandTheme();
  const displayName = brandName || 'VSFIT Personal';

  return (
    <View style={styles.root}>
      <Image
        source={brandLogoUrl ? { uri: brandLogoUrl } : require('../../assets/logo.png')}
        style={{ width: size, height: size * 0.6, flexShrink: 0 }}
        resizeMode="contain"
      />
      {showName ? (
        <Text style={[styles.name, { fontSize: textSize }]} numberOfLines={1}>
          {brandName ? displayName : (
            <>
              <Text style={{ color: primary }}>VSFIT</Text>
              <Text style={styles.rest}> Personal</Text>
            </>
          )}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0, flexShrink: 1 },
  name: { color: '#FFFFFF', fontFamily: F.disp, flexShrink: 1, minWidth: 0 },
  rest: { color: '#FFFFFF' },
});