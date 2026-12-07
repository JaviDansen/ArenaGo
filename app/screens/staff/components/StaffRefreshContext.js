import { createContext, useContext, useEffect, useRef } from 'react';

export const StaffRefreshContext = createContext(null);

// A tela mantém a leitura e suas guardas. O contêiner mantém somente o gesto e o indicador.
export function useStaffPullToRefresh(onRefresh, scope, enabled = true) {
  const register = useContext(StaffRefreshContext);
  const latest = useRef({ onRefresh, enabled });
  latest.current = { onRefresh, enabled };
  useEffect(() => {
    if (typeof register !== 'function' || !scope) return undefined;
    return register(() => latest.current.onRefresh(), () => (
      typeof latest.current.enabled === 'function' ? latest.current.enabled() : latest.current.enabled
    ));
  }, [register, scope]);
}
