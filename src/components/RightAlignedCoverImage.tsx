import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType, LayoutChangeEvent } from 'react-native';

export function RightAlignedCoverImage({
  source,
  sourceAspectRatio,
}: {
  source: ImageSourcePropType;
  sourceAspectRatio: number;
}) {
  const [frame, setFrame] = React.useState({ width: 0, height: 0 });

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setFrame((current) => current.width === width && current.height === height
      ? current
      : { width, height });
  };

  const imageWidth = Math.max(frame.width, frame.height * sourceAspectRatio);
  const imageHeight = imageWidth / sourceAspectRatio;

  return (
    <View pointerEvents="none" onLayout={onLayout} style={styles.frame}>
      {frame.width > 0 && frame.height > 0 && (
        <Image
          accessible={false}
          source={source}
          resizeMode="cover"
          style={[styles.image, {
            width: imageWidth,
            height: imageHeight,
            right: 0,
            top: (frame.height - imageHeight) / 2,
          }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  image: { position: 'absolute' },
});
