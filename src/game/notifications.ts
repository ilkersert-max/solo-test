/**
 * Native daily-reminder glue (Capacitor Local Notifications).
 *
 * Everything is local: the app schedules evening reminders for the next
 * REMINDER_DAYS_AHEAD days whenever it launches or the daily board is played,
 * and cancels them when the setting is off. No push server, no account.
 * On the web this module is a no-op and the settings row is hidden.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { REMINDER_NOTIFICATION_IDS, nextReminderDates } from '../core/reminder';
import { isReminderEnabled } from '../core/settings';
import { t } from '../i18n';

export function supportsDailyReminder(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Reconcile scheduled reminders with the setting + today's played state.
 * Returns true when notifications are (or were just) granted and scheduled.
 * `requestPermission` should only be true from the explicit settings toggle.
 */
export async function syncDailyReminder(playedToday: boolean, requestPermission = false): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await LocalNotifications.cancel({
      notifications: REMINDER_NOTIFICATION_IDS.map(id => ({ id })),
    });
    if (!isReminderEnabled()) return false;

    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      if (!requestPermission) return false;
      permission = await LocalNotifications.requestPermissions();
      if (permission.display !== 'granted') return false;
    }

    const dates = nextReminderDates(new Date(), playedToday);
    await LocalNotifications.schedule({
      notifications: dates.map((at, index) => ({
        id: REMINDER_NOTIFICATION_IDS[index],
        title: t('notifications.dailyTitle'),
        body: t('notifications.dailyBody'),
        schedule: { at, allowWhileIdle: false },
      })),
    });
    return true;
  } catch {
    // Notifications are best-effort; never break the game over them.
    return false;
  }
}
