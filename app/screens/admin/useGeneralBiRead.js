import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export function useBiVisibility(navigation) {
  const [visibility, setVisibility] = useState(null);
  const visible = useRef(null);
  useEffect(() => {
    let foreground = AppState.currentState == null || AppState.currentState === 'active';
    function update() {
      visible.current = foreground && navigation.isFocused() ? {} : null;
      setVisibility(visible.current);
    }
    const offFocus = navigation.addListener('focus', update);
    const offBlur = navigation.addListener('blur', () => {
      visible.current = null;
      setVisibility(null);
    });
    const subscription = AppState.addEventListener('change', state => {
      foreground = state === 'active';
      update();
    });
    update();
    return () => {
      visible.current = null;
      offFocus();
      offBlur();
      subscription.remove();
    };
  }, [navigation]);
  return { visibility, visible };
}

export function useGeneralBiRead(scope, load, isCurrent, onError) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (!scope) return undefined;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrent(scope);
    (async () => {
      try {
        const data = await load(controller.signal);
        if (current()) setSnapshot({ scope, data });
      } catch (error) {
        if (current()) {
          onError(error);
          setSnapshot({ scope, error });
        }
      }
    })();
    return () => controller.abort();
  }, [scope, load, isCurrent, onError]);
  return scope && snapshot?.scope === scope ? snapshot : { pending: Boolean(scope) };
}
