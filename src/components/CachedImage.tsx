import React from 'react';
import { Image, ImageProps, ImageStyle, StyleProp } from 'react-native';

interface CachedImageProps extends Omit<ImageProps, 'source'> {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
}

// RN Image wrapper that always applies force-cache, so product images are
// not re-downloaded on every render/list scroll.
export const CachedImage: React.FC<CachedImageProps> = ({ uri, style, ...rest }) => {
  if (!uri) return null;
  return <Image source={{ uri, cache: 'force-cache' }} style={style} {...rest} />;
};