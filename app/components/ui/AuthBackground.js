/**
 * ArenaGo Design System — AuthBackground Component (UI-02A)
 *
 * Contêiner visual reutilizável para autenticação e telas do participante:
 * - Fundo base dark (#05050A / #0B0B12) com ambientação roxa controlada.
 * - Asset compartilhado vertical com `cover`, fixo atrás do conteúdo.
 *   posicionado atrás do conteúdo com `pointerEvents="none"`.
 * - Fallback dark automático quando `imageSource={null}`, `disableImage={true}` ou caso
 *   o asset local não esteja disponível ou falhe ao carregar.
 * - Proteção de contraste no topo (`topStatusScrim`) para garantir legibilidade da StatusBar
 *   no Android mesmo sobre artes mais claras.
 * - Escurecimento uniforme e leve no participante; a transição inferior é mantida na welcome.
 * - Compatível com SafeAreaView, KeyboardAvoidingView e ScrollView sem interceptar toques.
 */

import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import colors from '../../theme/colors.js';

export const AUTH_BACKGROUND_ASSET_PATH = 'app/assets/images/auth/shared-background.png';
export const WELCOME_BACKGROUND_ASSET_PATH = 'app/assets/images/auth/welcome-art.png';

export const AUTH_BACKGROUND_PRESETS = {
  welcome: {
    imageOpacity: 1,
    topOverlayOpacity: 0,
    bottomOverlayOpacity: 0.55,
    statusScrimOpacity: 0.2,
  },
  loginWelcome: {
    imageOpacity: 1,
    topOverlayOpacity: 0.12,
    formScrimOpacity: 0.38,
    bottomOverlayOpacity: 0,
    statusScrimOpacity: 0,
    overlayColor: '#000000',
  },
  login: {
    imageOpacity: 1,
    topOverlayOpacity: 0.6,
    bottomOverlayOpacity: 0,
    statusScrimOpacity: 0,
  },
  register: {
    imageOpacity: 1,
    topOverlayOpacity: 0.6,
    bottomOverlayOpacity: 0,
    statusScrimOpacity: 0,
  },
  forgotPassword: {
    imageOpacity: 1,
    topOverlayOpacity: 0.6,
    bottomOverlayOpacity: 0,
    statusScrimOpacity: 0,
  },
};

const BOTTOM_SCRIM_STEP_COUNT = 24;
const TOP_STATUS_SCRIM_STEP_COUNT = 8;

function createBottomScrimWeights(stepCount) {
  const weights = [];
  const fadeZoneRatio = 0.68;

  for (let i = 0; i < stepCount; i += 1) {
    const t = i / (stepCount - 1);
    if (t <= fadeZoneRatio) {
      const u = t / fadeZoneRatio;
      // Smoothstep (3u^2 - 2u^3): derivada zero no início e no fim da rampa
      const eased = u * u * (3 - 2 * u);
      weights.push(Number(eased.toFixed(4)));
    } else {
      weights.push(1);
    }
  }

  return weights;
}

function createTopStatusScrimWeights(stepCount) {
  const weights = [];
  for (let i = 0; i < stepCount; i += 1) {
    const u = 1 - i / (stepCount - 1);
    const eased = u * u * (3 - 2 * u);
    weights.push(Number(eased.toFixed(4)));
  }
  return weights;
}

export const BOTTOM_SCRIM_WEIGHTS = createBottomScrimWeights(BOTTOM_SCRIM_STEP_COUNT);
export const TOP_STATUS_SCRIM_WEIGHTS = createTopStatusScrimWeights(TOP_STATUS_SCRIM_STEP_COUNT);

// Login: preserve contrast around the form, then reveal the lower artwork smoothly.
const LOGIN_SCRIM_WEIGHTS = Array.from({ length: 32 }, (_, index) => {
  const progress = Math.max(0, Math.min(1, (index / 31 - 0.55) / 0.38));
  return 1 - progress * progress * (3 - 2 * progress);
});

function loadDefaultAuthBackground() {
  try {
    // eslint-disable-next-line global-require
    return require('../../assets/images/auth/shared-background.png');
  } catch {
    return null;
  }
}

function loadDefaultWelcomeBackground() {
  try {
    // eslint-disable-next-line global-require
    return require('../../assets/images/auth/welcome-art.png');
  } catch {
    return null;
  }
}

const DEFAULT_AUTH_BACKGROUND_SOURCE = loadDefaultAuthBackground();
const DEFAULT_WELCOME_BACKGROUND_SOURCE = loadDefaultWelcomeBackground() || DEFAULT_AUTH_BACKGROUND_SOURCE;
const DEFAULT_BACKGROUND_SOURCE = DEFAULT_AUTH_BACKGROUND_SOURCE;

export function resolveDefaultBackgroundForVariant(variant = 'login') {
  if (variant === 'welcome' || variant === 'loginWelcome') {
    return DEFAULT_WELCOME_BACKGROUND_SOURCE;
  }
  return DEFAULT_AUTH_BACKGROUND_SOURCE;
}

export function resolveAuthBackgroundPreset(variant = 'login', customOverlayOpacity) {
  const base = AUTH_BACKGROUND_PRESETS[variant] || AUTH_BACKGROUND_PRESETS.login;
  if (typeof customOverlayOpacity === 'number' && !Number.isNaN(customOverlayOpacity)) {
    const clamped = Math.max(0, Math.min(1, customOverlayOpacity));
    if (variant !== 'welcome') {
      return { ...base, topOverlayOpacity: 0.6, bottomOverlayOpacity: 0 };
    }
    return {
      ...base,
      topOverlayOpacity: clamped,
      bottomOverlayOpacity: Math.min(1, clamped + 0.16),
    };
  }
  return base;
}

export function AuthBackground({
  children,
  variant = 'login',
  imageSource,
  disableImage = false,
  showAmbientGlow = true,
  overlayOpacity,
  solid = false,
  logoTopScrim = false,
  useSafeArea = true,
  style,
  contentStyle,
  testID = 'auth-background',
}) {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const preset = resolveAuthBackgroundPreset(variant, overlayOpacity);
  const defaultSource = resolveDefaultBackgroundForVariant(variant);
  const resolvedSource =
    disableImage || imageLoadFailed
      ? null
      : imageSource !== undefined
      ? imageSource
      : defaultSource;

  const ContentWrapper = useSafeArea ? SafeAreaView : View;
  const artwork = resolvedSource ? (
    <Image
      source={resolvedSource}
      resizeMode="cover"
      style={[styles.backgroundImage, { opacity: preset.imageOpacity }]}
      onError={() => setImageLoadFailed(true)}
      accessible={false}
      testID={`${testID}-image`}
    />
  ) : null;

  return (
    <View style={[styles.root, solid && styles.solid, style]} testID={testID}>
      {/* Camada de fundo e contraste (nunca intercepta toques nem leitura de tela) */}
      {!solid ? <View
        style={styles.backdropContainer}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`${testID}-backdrop`}
      >
        {/* Ambientação dark base / fallback */}
        {showAmbientGlow ? (
          <>
            <View style={styles.ambientTopGlow} pointerEvents="none" />
            <View style={styles.ambientBottomGlow} pointerEvents="none" />
          </>
        ) : null}

        {variant === 'loginWelcome' && artwork ? (
          <View style={styles.loginArtworkFrame} pointerEvents="none" testID={`${testID}-artwork-frame`}>
            {artwork}
          </View>
        ) : artwork}

        {/* Camada global de proteção de contraste */}
        <View
          style={[
            styles.overlayLayer,
            { backgroundColor: preset.overlayColor ?? colors.background.canvas, opacity: preset.topOverlayOpacity },
          ]}
          pointerEvents="none"
          testID={`${testID}-overlay-top`}
        />

        {variant === 'loginWelcome' ? (
          <View style={styles.overlayLayer} pointerEvents="none" testID={`${testID}-form-scrim`}>
            {LOGIN_SCRIM_WEIGHTS.map((weight, index) => (
              <View
                // eslint-disable-next-line react/no-array-index-key
                key={`login-scrim-${index}`} style={[styles.scrimBand, {
                  backgroundColor: '#000000', opacity: Number((weight * preset.formScrimOpacity).toFixed(4)),
                }]} pointerEvents="none" />
            ))}
          </View>
        ) : null}

        {logoTopScrim && variant !== 'welcome' ? (
          <View style={styles.logoTopScrim} pointerEvents="none" testID={`${testID}-logo-scrim`}>
            {Array.from({ length: 24 }, (_, index) => {
              const progress = 1 - Math.max(0, (index - 11) / 12);
              const intensity = logoTopScrim === 'strong' ? 0.96 : 0.88;
              return <View key={index} style={[styles.scrimBand, {
                backgroundColor: colors.background.canvas,
                opacity: intensity * progress * progress * (3 - 2 * progress),
              }]} />;
            })}
          </View>
        ) : null}

        {/* Proteção suave no topo para garantir contraste consistente da StatusBar (V03) */}
        <View
          style={styles.topStatusScrimLayer}
          pointerEvents="none"
          testID={`${testID}-overlay-status`}
        >
          {TOP_STATUS_SCRIM_WEIGHTS.map((weight, index) => (
            <View
              // eslint-disable-next-line react/no-array-index-key
              key={`top-scrim-${index}`}
              style={[
                styles.scrimBand,
                {
                  backgroundColor: colors.background.canvas,
                  opacity: Number((weight * preset.statusScrimOpacity).toFixed(4)),
                },
              ]}
              pointerEvents="none"
            />
          ))}
        </View>

        {/* Transição gradual inferior sem corte retangular brusco (V01) */}
        <View
          style={styles.bottomScrimLayer}
          pointerEvents="none"
          testID={`${testID}-overlay-bottom`}
        >
          {BOTTOM_SCRIM_WEIGHTS.map((weight, index) => (
            <View
              // eslint-disable-next-line react/no-array-index-key
              key={`bottom-scrim-${index}`}
              style={[
                styles.scrimBand,
                {
                  backgroundColor: colors.background.base,
                  opacity: Number((weight * preset.bottomOverlayOpacity).toFixed(4)),
                },
              ]}
              pointerEvents="none"
              testID={
                index === 0
                  ? `${testID}-overlay-bottom-start`
                  : index === BOTTOM_SCRIM_WEIGHTS.length - 1
                  ? `${testID}-overlay-bottom-end`
                  : undefined
              }
            />
          ))}
        </View>
      </View> : null}

      {/* Conteúdo interativo respeitando Safe Areas */}
      <ContentWrapper style={[styles.safeArea, contentStyle]}>
        {children}
      </ContentWrapper>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background.base,
  },
  solid: { backgroundColor: colors.background.base },
  backdropContainer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background.canvas,
    overflow: 'hidden',
  },
  ambientTopGlow: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 340,
    height: 340,
    borderRadius: 9999,
    backgroundColor: colors.brand.primaryDim,
  },
  ambientBottomGlow: {
    position: 'absolute',
    bottom: -140,
    left: -100,
    width: 300,
    height: 300,
    borderRadius: 9999,
    backgroundColor: 'rgba(95, 51, 250, 0.08)',
  },
  backgroundImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  loginArtworkFrame: {
    position: 'absolute',
    top: '34%',
    right: 0,
    width: '100%',
    maxWidth: 560,
    height: '100%',
  },
  overlayLayer: {
    ...StyleSheet.absoluteFill,
  },
  logoTopScrim: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 216,
  },
  topStatusScrimLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 88,
    flexDirection: 'column',
  },
  bottomScrimLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '74%',
    flexDirection: 'column',
  },
  scrimBand: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});

export default AuthBackground;
