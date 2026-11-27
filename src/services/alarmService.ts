import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import type { ScheduleBlock } from '../utils/scheduler';
import { getBlockDate } from '../utils/scheduler';

const NOTIFICATION_IDS_KEY = '@study-planner/notification-ids';
const STUDY_CHANNEL_ID = 'study-alarm-channel';
const BREAK_CHANNEL_ID = 'break-alarm-channel';
let browserNotificationTimers: number[] = [];

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    console.warn('Unable to configure the native notification handler.', error);
  }
}

export async function configureAlarmService(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
  }

  try {
    if (Platform.OS === 'android') {
      await Promise.all([
        Notifications.setNotificationChannelAsync(STUDY_CHANNEL_ID, {
          name: 'Study alarms',
          importance: Notifications.AndroidImportance.MAX,
          sound: 'study_start.wav',
          enableVibrate: true,
        }),
        Notifications.setNotificationChannelAsync(BREAK_CHANNEL_ID, {
          name: 'Break alarms',
          importance: Notifications.AndroidImportance.MAX,
          sound: 'break_start.wav',
          enableVibrate: true,
        }),
      ]);
    }
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    return permission.granted;
  } catch (error) {
    console.warn('Unable to configure native study notifications.', error);
    return false;
  }
}

export function triggerVoiceAlert(type: 'study' | 'break', subject: string, durationMinutes: number): void {
  const hours = durationMinutes / 60;
  const message = type === 'study'
    ? `Your ${hours}-hour session for ${subject} has started.`
    : durationMinutes === 45
      ? 'Time for a 45-minute meal break.'
      : `Time for a ${durationMinutes}-minute break.`;
  Speech.stop();
  Speech.speak(message, { rate: 0.95 });
}

export async function scheduleDailyTimelineNotifications(schedule: ScheduleBlock[], date = new Date()): Promise<void> {
  const permissionGranted = await configureAlarmService();
  if (!permissionGranted) {
    throw new Error('Notification permission was not granted. Enable notifications to receive schedule reminders.');
  }

  let oldIdentifiers: string | null = null;
  if (Platform.OS !== 'web') {
    oldIdentifiers = await AsyncStorage.getItem(NOTIFICATION_IDS_KEY);
  }
  if (Platform.OS === 'web') {
    browserNotificationTimers.forEach((timer) => window.clearTimeout(timer));
    browserNotificationTimers = [];
  } else if (oldIdentifiers) {
    const identifiers: unknown = JSON.parse(oldIdentifiers);
    if (!Array.isArray(identifiers) || !identifiers.every((id) => typeof id === 'string')) {
      throw new Error('Saved notification identifiers are invalid.');
    }
    try {
      await Promise.all(identifiers.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
    } catch (error) {
      console.warn('Unable to cancel previous study notifications.', error);
      throw new Error('Unable to update scheduled notifications.');
    }
  }

  const now = Date.now();
  const identifiers: string[] = [];
  for (const block of schedule) {
    if (block.status === 'complete') continue;
    const blockStart = getBlockDate(date, block);
    if (blockStart.getTime() <= now) continue;

    const isStudy = block.type === 'study';
    const title = isStudy ? 'Study session starting' : 'Time for a break';
    const body = isStudy ? `Get ready for ${block.subject}.` : `${block.subject} is on your timeline.`;
    if (Platform.OS === 'web') {
      const timer = window.setTimeout(() => {
        if (Notification.permission === 'granted') {
          new Notification(title, { body });
        }
      }, blockStart.getTime() - now);
      browserNotificationTimers.push(timer);
      identifiers.push(`web-${block.id}-${blockStart.getTime()}`);
      continue;
    }

    try {
      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: isStudy ? 'study_start.wav' : 'break_start.wav',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: blockStart,
          channelId: isStudy ? STUDY_CHANNEL_ID : BREAK_CHANNEL_ID,
        },
      });
      identifiers.push(identifier);
    } catch (error) {
      console.warn('Unable to schedule a native study notification.', error);
      throw new Error('Unable to schedule the daily timeline notifications.');
    }
  }
  await AsyncStorage.setItem(NOTIFICATION_IDS_KEY, JSON.stringify(identifiers));
}
