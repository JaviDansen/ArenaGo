import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  StyleSheet,
  View,
} from 'react-native';
import {
  hideNativeSplashAsync,
  markSplashCompleted,
} from '../../services/splashScreenService';

function loadOfficialLogo() {
  try {
    // eslint-disable-next-line global-require
    return require('../../assets/images/logo-arenago.png');
  } catch {
    try {
      // eslint-disable-next-line global-require
      return require('../../assets/splash-icon.png');
    } catch {
      return null;
    }
  }
}

const defaultLogoSource = loadOfficialLogo();

export const ANIMATION_DEFAULTS = {
  INTRO_DURATION_MS: 1200,
  HOLD_DURATION_MS: 100,
  FADE_DURATION_MS: 300,
  DISMISS_FALLBACK_GRACE_MS: 50, // Margem para entrega do callback nativo
  TARGET_TOTAL_DURATION_MS: 1600, // 1200 + 100 + 300 ms
  MIN_DISPLAY_TIME_MS: 1300,      // Entrada e permanência antes da saída
  MAX_WAIT_MS: 3500,              // Limite máximo de espera por inicializações lentas
  SAFETY_TIMEOUT_MS: 5000,        // Timeout absoluto de segurança
  PREPARATION_TIMEOUT_MS: 250,    // Timeout de segurança para ambientes sem medição onLayout
  REDUCE_MOTION_TIMEOUT_MS: 150,
  INITIALIZATION_GRACE_MS: 2200, // Referência temporal anterior, independente da nova animação
  SCALE_START: 0.65,
  SCALE_PEAK: 1.1,
  SCALE_END: 1.0,
};

export default function AnimatedSplashScreen({
  isReady = true,
  onDismissStart,
  onDismiss,
  animationDurationMs = ANIMATION_DEFAULTS.INTRO_DURATION_MS,
  holdDurationMs = ANIMATION_DEFAULTS.HOLD_DURATION_MS,
  fadeDurationMs = ANIMATION_DEFAULTS.FADE_DURATION_MS,
  maxWaitMs = ANIMATION_DEFAULTS.MAX_WAIT_MS,
  safetyTimeoutMs = ANIMATION_DEFAULTS.SAFETY_TIMEOUT_MS,
  preparationTimeoutMs = ANIMATION_DEFAULTS.PREPARATION_TIMEOUT_MS,
  imageSource = defaultLogoSource,
  reduceMotion = undefined,
  splashModule = undefined,
}) {
  const [isReducedMotion, setIsReducedMotion] = useState(
    typeof reduceMotion === 'boolean' ? reduceMotion : null
  );
  const [isPrepared, setIsPrepared] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [holdFinished, setHoldFinished] = useState(false);

  const isPreparedRef = useRef(false);
  const isDismissingRef = useRef(false);
  const isDismissedRef = useRef(false);
  const dismissTimersRef = useRef(new Set());
  const mountedRef = useRef(true);
  const startedAtRef = useRef(Date.now());
  const preparedAtRef = useRef(null);
  const fadeRef = useRef(null);
  const introRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      dismissTimersRef.current.forEach(clearTimeout);
      dismissTimersRef.current.clear();
      fadeRef.current?.stop();
    };
  }, []);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(ANIMATION_DEFAULTS.SCALE_START)).current;

  // 1. Detectar preferência por movimento reduzido
  useEffect(() => {
    let current = true;
    let settled = false;
    let timer;
    const settle = enabled => {
      if (!current || settled) return;
      settled = true;
      clearTimeout(timer);
      setIsReducedMotion(Boolean(enabled));
    };
    if (typeof reduceMotion === 'boolean') {
      settle(reduceMotion);
      return;
    }
    timer = setTimeout(() => settle(true), ANIMATION_DEFAULTS.REDUCE_MOTION_TIMEOUT_MS);
    if (typeof AccessibilityInfo?.isReduceMotionEnabled === 'function') {
      Promise.resolve().then(() => AccessibilityInfo.isReduceMotionEnabled())
        .then(settle, () => settle(true));
    } else {
      settle(true);
    }
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [reduceMotion]);

  // Função centralizada para confirmar preparação da composição React Native
  const markPrepared = useCallback(() => {
    if (isPreparedRef.current) {
      return;
    }
    isPreparedRef.current = true;
    preparedAtRef.current = Date.now();
    setIsPrepared(true);
    void hideNativeSplashAsync(splashModule);
  }, [splashModule]);

  // 2. Ocultar Splash nativa somente após a camada React Native concluir layout com medição válida
  const handleLayout = useCallback(
    (event) => {
      const layout = event?.nativeEvent?.layout;
      if (!layout || (layout.width > 0 && layout.height > 0)) {
        markPrepared();
      }
    },
    [markPrepared]
  );

  // Fallback de segurança para ambientes onde onLayout não dispara (mocks de teste, headless)
  useEffect(() => {
    const timer = setTimeout(() => {
      markPrepared();
    }, preparationTimeoutMs);
    return () => clearTimeout(timer);
  }, [markPrepared, preparationTimeoutMs]);

  // 3. Execução da fase de entrada (fade-in + zoom suave)
  // Inicia rigorosamente após a preparação da camada React Native
  useEffect(() => {
    if (!isPrepared || isReducedMotion === null) {
      return;
    }

    let animation = null;
    let current = true;

    if (isReducedMotion) {
      logoScale.setValue(1);
      animation = Animated.timing(logoOpacity, {
        toValue: 1,
        duration: Math.min(animationDurationMs, 200),
        useNativeDriver: true,
      });
    } else {
      logoScale.setValue(ANIMATION_DEFAULTS.SCALE_START);
      animation = Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: animationDurationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(logoScale, {
            toValue: ANIMATION_DEFAULTS.SCALE_PEAK,
            duration: Math.round(animationDurationMs * 0.75),
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(logoScale, {
            toValue: ANIMATION_DEFAULTS.SCALE_END,
            duration: animationDurationMs - Math.round(animationDurationMs * 0.75),
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]);
    }

    animation.start(({ finished } = {}) => {
      if (current && mountedRef.current && !isDismissedRef.current && finished) setIntroFinished(true);
    });
    introRef.current = animation;

    return () => {
      current = false;
      if (animation && typeof animation.stop === 'function') {
        animation.stop();
      }
      if (introRef.current === animation) introRef.current = null;
    };
  }, [animationDurationMs, isPrepared, isReducedMotion, logoOpacity, logoScale]);

  // 4. Breve permanência estável da logo
  useEffect(() => {
    if (!introFinished || isDismissedRef.current) {
      return;
    }

    const holdTimer = setTimeout(() => {
      setHoldFinished(true);
    }, holdDurationMs);
    dismissTimersRef.current.add(holdTimer);

    return () => {
      clearTimeout(holdTimer);
      dismissTimersRef.current.delete(holdTimer);
    };
  }, [holdDurationMs, introFinished]);

  // Conclusão independente do driver nativo: todas as origens convergem aqui.
  const completeSplash = useCallback(() => {
    if (!mountedRef.current || isDismissedRef.current) return;
    isDismissedRef.current = true;
    dismissTimersRef.current.forEach(clearTimeout);
    dismissTimersRef.current.clear();
    introRef.current?.stop();
    fadeRef.current?.stop();
    containerOpacity.setValue(0);
    markSplashCompleted();
    onDismiss?.();
  }, [containerOpacity, onDismiss]);

  // 5. Saída iniciada e remoção concluída têm guardas distintas.
  const dismissSplash = useCallback(() => {
    if (!mountedRef.current || isDismissedRef.current || isDismissingRef.current) {
      return;
    }
    isDismissingRef.current = true;
    const fallback = setTimeout(completeSplash,
      fadeDurationMs + ANIMATION_DEFAULTS.DISMISS_FALLBACK_GRACE_MS);
    dismissTimersRef.current.add(fallback);

    // Notifica o início da saída para sincronizar a revelação gradual do conteúdo principal
    if (typeof onDismissStart === 'function') {
      onDismissStart();
    }

    fadeRef.current = Animated.timing(containerOpacity, {
      toValue: 0,
      duration: fadeDurationMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    // finished:false também encerra; callback ausente é coberto pelo watchdog.
    fadeRef.current.start(completeSplash);
  }, [completeSplash, containerOpacity, fadeDurationMs, onDismissStart]);

  // 6. Transição após tempo mínimo e prontidão da aplicação
  useEffect(() => {
    if (!introFinished || !holdFinished || isDismissedRef.current) {
      return;
    }

    if (isReady) {
      dismissSplash();
      return;
    }

    // O prazo lento usa a referência anterior, e não a nova duração visual.
    // A sessão pronta pode sair imediatamente após a animação.
    const deadline = (preparedAtRef.current ?? startedAtRef.current)
      + ANIMATION_DEFAULTS.INITIALIZATION_GRACE_MS + maxWaitMs;
    const waitTimer = setTimeout(() => {
      dismissSplash();
    }, Math.max(0, deadline - Date.now()));
    dismissTimersRef.current.add(waitTimer);

    return () => {
      clearTimeout(waitTimer);
      dismissTimersRef.current.delete(waitTimer);
    };
  }, [dismissSplash, holdFinished, introFinished, isReady, maxWaitMs]);

  // 7. Timeout de segurança absoluto contra Splash presa
  useEffect(() => {
    if (isDismissedRef.current) return undefined;
    const safetyTimer = setTimeout(() => {
      dismissSplash();
    }, Math.max(0, startedAtRef.current + safetyTimeoutMs - Date.now()));
    // Independe da guarda de saída iniciada e do callback da animação.
    const removalTimer = setTimeout(completeSplash, Math.max(0,
      startedAtRef.current + safetyTimeoutMs + fadeDurationMs
        + ANIMATION_DEFAULTS.DISMISS_FALLBACK_GRACE_MS - Date.now()));
    dismissTimersRef.current.add(safetyTimer);
    dismissTimersRef.current.add(removalTimer);
    return () => {
      clearTimeout(safetyTimer);
      clearTimeout(removalTimer);
      dismissTimersRef.current.delete(safetyTimer);
      dismissTimersRef.current.delete(removalTimer);
    };
  }, [completeSplash, dismissSplash, fadeDurationMs, safetyTimeoutMs]);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: containerOpacity,
        },
      ]}
      onLayout={handleLayout}
      testID="animated-splash-screen"
      pointerEvents="box-none"
    >
      <Animated.View
        style={[
          styles.logoWrapper,
          {
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          },
        ]}
      >
        {imageSource && (
          <Image
            source={imageSource}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="ArenaGO"
            accessibilityRole="image"
          />
        )}
      </Animated.View>
    </Animated.View>
  );
}

export const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: '#1C0A35',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999999,
    elevation: 999999,
  },
  logoWrapper: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  logo: {
    width: '72%',
    maxWidth: 320,
    aspectRatio: 1024 / 341, // Proporção oficial da logo horizontal
  },
});
