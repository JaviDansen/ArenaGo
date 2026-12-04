import React from 'react';
import { Text } from 'react-native';
import LineIcon from './LineIcon';
import { catalogIcons } from './catalogIcons';

export default function CatalogIcon({ iconKey, size = 24, color, style }) {
  if (!Object.hasOwn(catalogIcons, iconKey) || iconKey === 'gamepad') {
    return <LineIcon name="gamepad" size={size} color={color} />;
  }
  return <Text style={[{ fontSize: size, color }, style]}>{catalogIcons[iconKey][1]}</Text>;
}
