import { useEffect, useEffectEvent } from "react";
export function useConnectionRecovery(refresh: () => Promise<void>) {
  const recover = useEffectEvent(() => {
    void refresh();
  });
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") recover();
    };
    const onOnline = () => recover();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, []);
}
