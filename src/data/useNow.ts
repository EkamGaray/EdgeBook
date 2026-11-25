// The current moment, refreshed every 30 seconds and when the app comes back
// to the foreground, for the session clock on Home.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const REFRESH_EVERY_MS = 30_000;

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, REFRESH_EVERY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return now;
}
