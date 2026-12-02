import { Image, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '../../components/ui/ScreenHeader';

export function AuthBrandHeader({ onBack, testID }) {
  return (
    <View>
      <ScreenHeader onBack={onBack} testID={testID} />
      <View style={styles.logoOverlay} pointerEvents="none" testID={testID ? `${testID}-logo-container` : undefined}>
        <Image source={require('../../assets/images/logo-arenago.png')} style={styles.logo}
          resizeMode="contain" accessible accessibilityRole="image" accessibilityLabel="ArenaGO"
          testID={testID ? `${testID}-logo` : undefined} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  logoOverlay: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  logo: { width: 124.8, height: 41.6, maxWidth: '50%', transform: [{ translateY: 1.2 }] },
});
