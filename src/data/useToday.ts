// The device's calendar date ("YYYY-MM-DD") that stays current while a
// screen is open: it is checked every minute and whenever the app comes back
// to the foreground, so the checklist and "this week" switch over at midnight.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localToday } from '../stats/dates';

const CHECK_EVERY_MS = 60_000;

export function useToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    const timer = setInterval(refresh, CHECK_EVERY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return today;
}
