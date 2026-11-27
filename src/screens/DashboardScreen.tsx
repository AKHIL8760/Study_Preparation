import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import type { DashboardScreenProps, UserProfile } from '../navigation';
import { scheduleDailyTimelineNotifications, triggerVoiceAlert } from '../services/alarmService';
import { colors } from '../theme';
import {
  adaptiveReschedule,
  FULL_STACK_COURSES,
  FULL_STACK_COURSE_TARGET_HOURS,
  FULL_STACK_STUDY_BLOCK_ID,
  formatBlockTime,
  generateDailySchedule,
  getBlockDate,
  type FullStackCourse,
  type ScheduleBlock,
} from '../utils/scheduler';

const PROFILE_KEY = '@study-planner/profile';
const SESSION_KEY = '@study-planner/session';
const SCHEDULE_PREFIX = '@study-planner/schedule';
const COMPLETED_DAYS_KEY = '@study-planner/completed-days';
const FULL_STACK_PROGRESS_PREFIX = '@study-planner/full-stack-progress';
const FULL_STACK_SESSION_HOURS = 2;

type FullStackProgress = {
  activeCourse: FullStackCourse;
  hours: Record<FullStackCourse, number>;
  completedSessions: string[];
};

function createDefaultFullStackProgress(): FullStackProgress {
  return {
    activeCourse: 'HTML',
    hours: { HTML: 0, CSS: 0, JavaScript: 0, 'React & Backend': 0 },
    completedSessions: [],
  };
}

function isFullStackCourse(value: string): value is FullStackCourse {
  return FULL_STACK_COURSES.some((course) => course === value);
}

function isCourseUnlocked(course: FullStackCourse, hours: Record<FullStackCourse, number>): boolean {
  const courseIndex = FULL_STACK_COURSES.indexOf(course);
  return FULL_STACK_COURSES.slice(0, courseIndex).every((previous) => (
    hours[previous] >= FULL_STACK_COURSE_TARGET_HOURS[previous]
  ));
}

function parseFullStackProgress(value: unknown): FullStackProgress {
  const defaults = createDefaultFullStackProgress();
  if (!value || typeof value !== 'object') return defaults;

  const saved = value as Record<string, unknown>;
  const savedHours = saved.hours && typeof saved.hours === 'object'
    ? saved.hours as Record<string, unknown>
    : {};
  const hours = { ...defaults.hours };
  for (const course of FULL_STACK_COURSES) {
    const savedValue = savedHours[course];
    if (typeof savedValue === 'number' && Number.isFinite(savedValue)) {
      hours[course] = Math.min(FULL_STACK_COURSE_TARGET_HOURS[course], Math.max(0, savedValue));
    }
  }

  const unlockedCourses = FULL_STACK_COURSES.filter((course) => isCourseUnlocked(course, hours));
  const firstIncompleteCourse = unlockedCourses.find((course) => (
    hours[course] < FULL_STACK_COURSE_TARGET_HOURS[course]
  ));
  const activeCourse = typeof saved.activeCourse === 'string'
    && isFullStackCourse(saved.activeCourse)
    && isCourseUnlocked(saved.activeCourse, hours)
    ? saved.activeCourse
    : firstIncompleteCourse ?? FULL_STACK_COURSES[FULL_STACK_COURSES.length - 1];
  const completedSessions = Array.isArray(saved.completedSessions)
    ? saved.completedSessions.filter((session): session is string => typeof session === 'string')
    : [];
  return { activeCourse, hours, completedSessions };
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`;
}

function getCurrentStreak(dateKeys: string[], todayKey: string): number {
  const completed = new Set(dateKeys);
  const cursor = new Date();
  if (!completed.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (completed.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => `${part}`.padStart(2, '0')).join(':');
}

function getBlockTitle(block: ScheduleBlock): string {
  if (block.type === 'study') return block.subject;
  return block.type === 'mealBreak' ? 'Meal break' : 'Short break';
}

function getProfileSelectionKey(profile: UserProfile): string {
  return encodeURIComponent(JSON.stringify([
    profile.category,
    profile.group ?? '',
    profile.track ?? '',
    profile.stream ?? '',
    profile.subjects ?? [],
  ]));
}

export default function DashboardScreen({ navigation }: DashboardScreenProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [schedule, setSchedule] = useState<ScheduleBlock[] | null>(null);
  const [completedDays, setCompletedDays] = useState<string[]>([]);
  const [fullStackProgress, setFullStackProgress] = useState<FullStackProgress>(createDefaultFullStackProgress);
  const [progressLoadedKey, setProgressLoadedKey] = useState('');
  const [progressSaving, setProgressSaving] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState('');
  const [notificationNotice, setNotificationNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const lastAnnouncedBlock = useRef<string | null>(null);
  const previousActiveBlock = useRef<ScheduleBlock | null>(null);
  const fullStackProgressRef = useRef<FullStackProgress>(createDefaultFullStackProgress());
  const handledFullStackSessions = useRef(new Set<string>());

  const todayKey = localDateKey(new Date(now));
  const scheduleKey = profile
    ? `${SCHEDULE_PREFIX}:${todayKey}:${profile.email}:${getProfileSelectionKey(profile)}`
    : '';
  const fullStackKey = profile?.category === 'Job Preparation' && profile.track === 'IT'
    ? `${FULL_STACK_PROGRESS_PREFIX}:${profile.email}`
    : '';
  const isFullStackUser = !!fullStackKey;

  const refreshNotifications = useCallback(async () => {
    if (!profile || !schedule || loading) return;
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    try {
      await scheduleDailyTimelineNotifications(schedule, day);
      setNotificationNotice('');
    } catch (notificationError) {
      setNotificationNotice(notificationError instanceof Error
        ? notificationError.message
        : 'Unable to schedule reminders.');
    }
  }, [profile, schedule, loading]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const [profileJson, datesJson] = await Promise.all([
          AsyncStorage.getItem(PROFILE_KEY),
          AsyncStorage.getItem(COMPLETED_DAYS_KEY),
        ]);
        if (!profileJson) {
          navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
          return;
        }

        const storedProfile: UserProfile = JSON.parse(profileJson);
        if ((storedProfile.category as string) === '10th') {
          storedProfile.category = '10th Class';
          await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(storedProfile));
        }
        const needsCurriculumSetup = storedProfile.category === 'Intermediate'
          ? !storedProfile.group
          : storedProfile.category === 'B.Tech'
            ? !storedProfile.stream || !storedProfile.subjects || storedProfile.subjects.length < 3 || storedProfile.subjects.length > 6
            : storedProfile.category === 'Job Preparation' && !storedProfile.track;
        if (needsCurriculumSetup) {
          navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
          return;
        }

        const storedDates: unknown = datesJson ? JSON.parse(datesJson) : [];
        if (!Array.isArray(storedDates) || !storedDates.every((value) => typeof value === 'string')) {
          throw new Error('Saved completion history is invalid.');
        }
        if (active) {
          setProfile(storedProfile);
          setCompletedDays(storedDates);
        }
      } catch (loadError) {
        if (active) setNotice(loadError instanceof Error ? loadError.message : 'Unable to load your study plan.');
      }
    };
    void loadProfile();
    return () => { active = false; };
  }, [navigation]);

  useEffect(() => {
    if (!profile || !scheduleKey || (fullStackKey && progressLoadedKey !== fullStackKey)) return;
    let active = true;
    const loadSchedule = async () => {
      setLoading(true);
      try {
        const savedSchedule = await AsyncStorage.getItem(scheduleKey);
        let nextSchedule: ScheduleBlock[];
        if (savedSchedule) {
          const parsed: unknown = JSON.parse(savedSchedule);
          if (!Array.isArray(parsed)) throw new Error('Saved daily schedule is invalid.');
          nextSchedule = parsed as ScheduleBlock[];
        } else {
          nextSchedule = generateDailySchedule(profile, new Date(now), fullStackProgressRef.current.activeCourse);
        }
        if (isFullStackUser) {
          nextSchedule = nextSchedule.map((block) => (
            block.id === FULL_STACK_STUDY_BLOCK_ID && block.status !== 'complete'
              ? { ...block, subject: fullStackProgressRef.current.activeCourse }
              : block
          ));
        }
        if (active) {
          setSchedule(nextSchedule);
          setLoading(false);
        }
      } catch (loadError) {
        if (active) {
          setNotice(loadError instanceof Error ? loadError.message : 'Unable to load your daily schedule.');
          setLoading(false);
        }
      }
    };
    void loadSchedule();
    return () => { active = false; };
  }, [profile, scheduleKey, fullStackKey, progressLoadedKey]);

  useEffect(() => {
    if (!profile || !schedule || loading) return;
    let active = true;
    const persistSchedule = async () => {
      try {
        await AsyncStorage.setItem(scheduleKey, JSON.stringify(schedule));
      } catch (saveError) {
        if (active) setNotice(saveError instanceof Error ? saveError.message : 'Unable to save schedule changes.');
      }
    };
    void persistSchedule();
    void refreshNotifications();
    return () => { active = false; };
  }, [profile, schedule, loading, scheduleKey, refreshNotifications]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshNotifications();
    });
    return () => subscription.remove();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!fullStackKey) {
      const defaults = createDefaultFullStackProgress();
      fullStackProgressRef.current = defaults;
      setFullStackProgress(defaults);
      handledFullStackSessions.current = new Set();
      setProgressLoadedKey('');
      return;
    }
    let active = true;
    const loadProgress = async () => {
      try {
        const savedProgress = await AsyncStorage.getItem(fullStackKey);
        const progress = savedProgress
          ? parseFullStackProgress(JSON.parse(savedProgress))
          : createDefaultFullStackProgress();
        if (active) {
          fullStackProgressRef.current = progress;
          setFullStackProgress(progress);
          handledFullStackSessions.current = new Set(progress.completedSessions);
        }
      } catch (loadError) {
        if (active) {
          const defaults = createDefaultFullStackProgress();
          fullStackProgressRef.current = defaults;
          setFullStackProgress(defaults);
          handledFullStackSessions.current = new Set();
          setNotice(loadError instanceof Error ? loadError.message : 'Unable to load Full Stack progress.');
        }
      } finally {
        if (active) setProgressLoadedKey(fullStackKey);
      }
    };
    void loadProgress();
    return () => { active = false; };
  }, [fullStackKey]);

  const targetBlock = useMemo(() => {
    if (!schedule) return undefined;
    const available = schedule.filter((block) => block.status !== 'complete');
    return available.find((block) => {
      const start = getBlockDate(new Date(now), block).getTime();
      const end = start + block.durationMinutes * 60_000;
      return now >= start && now < end;
    }) ?? available.find((block) => getBlockDate(new Date(now), block).getTime() > now);
  }, [schedule, now]);

  const targetStart = targetBlock ? getBlockDate(new Date(now), targetBlock).getTime() : 0;
  const isActive = !!targetBlock && now >= targetStart;
  const secondsLeft = targetBlock
    ? Math.max(0, Math.ceil(((isActive ? targetStart + targetBlock.durationMinutes * 60_000 : targetStart) - now) / 1000))
    : 0;
  const targetIdentity = targetBlock ? `${todayKey}:${targetBlock.id}:${targetBlock.startMinute}` : '';

  const persistFullStackProgress = async (progress: FullStackProgress) => {
    fullStackProgressRef.current = progress;
    setFullStackProgress(progress);
    if (!fullStackKey) return;
    setProgressSaving(true);
    try {
      await AsyncStorage.setItem(fullStackKey, JSON.stringify(progress));
    } catch (saveError) {
      setNotice(saveError instanceof Error ? saveError.message : 'Unable to save Full Stack course progress.');
    } finally {
      setProgressSaving(false);
    }
  };

  const recordFullStackSession = async (block: ScheduleBlock) => {
    if (
      !fullStackKey
      || block.type !== 'study'
      || block.id !== FULL_STACK_STUDY_BLOCK_ID
      || block.durationMinutes !== 120
    ) return;

    const sessionId = `${todayKey}:${block.id}`;
    if (handledFullStackSessions.current.has(sessionId)) return;
    handledFullStackSessions.current.add(sessionId);

    const current = fullStackProgressRef.current;
    const course = isFullStackCourse(block.subject) ? block.subject : current.activeCourse;
    const targetHours = FULL_STACK_COURSE_TARGET_HOURS[course];
    const currentHours = current.hours[course];
    const loggedHours = Math.min(targetHours, currentHours + FULL_STACK_SESSION_HOURS);
    const courseCompleted = currentHours < targetHours && loggedHours >= targetHours;
    const nextCourse = FULL_STACK_COURSES[FULL_STACK_COURSES.indexOf(course) + 1];
    const nextProgress: FullStackProgress = {
      ...current,
      activeCourse: courseCompleted && nextCourse ? nextCourse : current.activeCourse,
      hours: { ...current.hours, [course]: loggedHours },
      completedSessions: [...current.completedSessions, sessionId],
    };

    await persistFullStackProgress(nextProgress);
    if (!courseCompleted) return;

    const message = nextCourse
      ? `Your ${course} course is completely finished! Next, let's start learning ${nextCourse}.`
      : `Your ${course} course is completely finished! You have completed the Full Stack learning path.`;
    Speech.stop();
    Speech.speak(message, { rate: 0.95 });
    if (Platform.OS === 'web') {
      window.alert(message);
    } else {
      Alert.alert('Course completed', message);
    }
  };

  const completeBlock = async (block: ScheduleBlock) => {
    setSchedule((current) => current?.map((item) => item.id === block.id ? { ...item, status: 'complete' } : item) ?? null);
    if (block.type === 'study' && !completedDays.includes(todayKey)) {
      const updatedDates = [...new Set([...completedDays, todayKey])];
      setCompletedDays(updatedDates);
      try {
        await AsyncStorage.setItem(COMPLETED_DAYS_KEY, JSON.stringify(updatedDates));
      } catch (saveError) {
        setNotice(saveError instanceof Error ? saveError.message : 'Unable to save your streak.');
      }
    }
    await recordFullStackSession(block);
  };

  const selectFullStackCourse = async (course: FullStackCourse) => {
    const current = fullStackProgressRef.current;
    const alreadyComplete = current.hours[course] >= FULL_STACK_COURSE_TARGET_HOURS[course];
    if (
      !isCourseUnlocked(course, current.hours)
      || (alreadyComplete && course !== current.activeCourse)
    ) return;
    setDropdownOpen(false);
    if (course === current.activeCourse) return;

    await persistFullStackProgress({ ...current, activeCourse: course });
    if (targetBlock?.id === FULL_STACK_STUDY_BLOCK_ID && isActive) return;
    setSchedule((currentSchedule) => currentSchedule?.map((block) => (
      block.id === FULL_STACK_STUDY_BLOCK_ID && block.status !== 'complete'
        ? { ...block, subject: course }
        : block
    )) ?? null);
  };

  useEffect(() => {
    if (!targetBlock || !isActive) return;
    const previousBlock = previousActiveBlock.current;
    if (previousBlock?.id === FULL_STACK_STUDY_BLOCK_ID && previousBlock.status !== 'complete') {
      const previousEnd = getBlockDate(new Date(now), previousBlock).getTime() + previousBlock.durationMinutes * 60_000;
      if (now >= previousEnd) void completeBlock(previousBlock);
    }
    previousActiveBlock.current = targetBlock;
  }, [targetIdentity, isActive]);

  useEffect(() => {
    const fullStackBlock = schedule?.find((block) => (
      block.id === FULL_STACK_STUDY_BLOCK_ID && block.type === 'study' && block.status !== 'complete'
    ));
    if (!fullStackKey || !fullStackBlock) return;
    const blockEnd = getBlockDate(new Date(now), fullStackBlock).getTime() + fullStackBlock.durationMinutes * 60_000;
    if (now >= blockEnd) void completeBlock(fullStackBlock);
  }, [schedule, fullStackKey, todayKey, now]);

  useEffect(() => {
    if (!targetBlock || !isActive || lastAnnouncedBlock.current === targetIdentity) return;
    const previousBlock = lastAnnouncedBlock.current;
    lastAnnouncedBlock.current = targetIdentity;
    if (!previousBlock && now - targetStart > 10_000) return;

    if (targetBlock.type === 'study') {
      triggerVoiceAlert('study', targetBlock.subject, targetBlock.durationMinutes);
    } else {
      triggerVoiceAlert('break', '', targetBlock.durationMinutes);
    }
  }, [targetIdentity, isActive]);

  const skipBlock = (block: ScheduleBlock) => {
    if (block.type !== 'study') return;
    try {
      setSchedule((current) => current ? adaptiveReschedule(current, block.id) : null);
      setNotice(`${block.subject} moved to the end of today’s plan.`);
    } catch (rescheduleError) {
      setNotice(rescheduleError instanceof Error ? rescheduleError.message : 'Unable to reschedule this block.');
    }
  };

  const testVoiceAlert = () => {
    const block = targetBlock ?? schedule?.find((item) => item.type === 'study');
    if (!block) {
      setNotice('There is no scheduled session to announce.');
      return;
    }
    triggerVoiceAlert(
      block.type === 'study' ? 'study' : 'break',
      block.type === 'study' ? block.subject : '',
      block.durationMinutes,
    );
  };

  const openNotificationSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (settingsError) {
      setNotificationNotice(settingsError instanceof Error
        ? settingsError.message
        : 'Unable to open app settings. Enable notifications in your device settings.');
    }
  };

  const changeTrack = async () => {
    try {
      await AsyncStorage.removeItem(PROFILE_KEY);
      navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
    } catch (changeError) {
      setNotice(changeError instanceof Error ? changeError.message : 'Unable to change your study track.');
    }
  };

  const logout = async () => {
    try {
      await AsyncStorage.removeItem(SESSION_KEY);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (logoutError) {
      setNotice(logoutError instanceof Error ? logoutError.message : 'Unable to sign out.');
    }
  };

  const studyBlocks = schedule?.filter((block) => block.type === 'study') ?? [];
  const completedCount = studyBlocks.filter((block) => block.status === 'complete').length;
  const streak = getCurrentStreak(completedDays, todayKey);
  const showFullStackProgress = isFullStackUser && progressLoadedKey === fullStackKey;

  if (!profile || loading || !schedule) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingTitle}>Getting your plan ready…</Text>
          {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.greeting}>YOUR DAILY PLAN</Text>
            <Text style={styles.headerTitle}>{profile.displayName ? `Hi, ${profile.displayName}` : 'Keep showing up.'}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity accessibilityRole="button" onPress={() => { void changeTrack(); }} style={styles.changeButton}>
              <Text style={styles.changeButtonText}>Change Track</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={logout} style={styles.logoutButton}>
              <Text style={styles.logoutButtonText}>Log out</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.statsCard}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{streak}</Text>
            <Text style={styles.statLabel}>DAY STREAK</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{completedCount}<Text style={styles.statTotal}>/{studyBlocks.length}</Text></Text>
            <Text style={styles.statLabel}>SESSIONS DONE</Text>
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${studyBlocks.length ? completedCount / studyBlocks.length * 100 : 0}%` }]} /></View>
        </View>

        <View style={styles.activeCard}>
          <View style={styles.activeCardTop}>
            <Text style={styles.activeEyebrow}>{isActive ? 'IN PROGRESS' : targetBlock ? 'UP NEXT' : 'PLAN COMPLETE'}</Text>
            <View style={styles.liveDot} />
          </View>
          <Text style={styles.activeTitle}>{targetBlock ? getBlockTitle(targetBlock) : 'You’re all done for today'}</Text>
          <Text style={styles.activeSub}>
            {targetBlock
              ? `${formatBlockTime(targetBlock.startMinute, targetBlock.durationMinutes)}  ·  ${profile.category}${profile.group ? ` ${profile.group}` : ''}${profile.track ? ` · ${profile.track}` : ''}${profile.stream ? ` · ${profile.stream}` : ''}`
              : 'Great work. Take a moment to celebrate your progress.'}
          </Text>
          <View style={styles.countdownRow}>
            <View>
              <Text style={styles.countdownLabel}>{targetBlock ? isActive ? 'TIME LEFT' : 'STARTS IN' : 'NICE WORK'}</Text>
              <Text style={styles.countdown}>{targetBlock ? formatCountdown(secondsLeft) : '✓'}</Text>
            </View>
            <TouchableOpacity onPress={testVoiceAlert} style={styles.voiceButton}>
              <Text style={styles.voiceIcon}>◖))</Text>
              <Text style={styles.voiceLabel}>Test Voice</Text>
            </TouchableOpacity>
          </View>
        </View>

        {showFullStackProgress && (
          <View style={styles.moduleCard}>
            <Text style={styles.moduleEyebrow}>FULL STACK DEVELOPMENT</Text>
            <Text style={styles.moduleTitle}>Course progress</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: dropdownOpen, disabled: progressSaving }}
              disabled={progressSaving}
              onPress={() => setDropdownOpen((open) => !open)}
              style={[styles.courseSelector, progressSaving && styles.disabled]}
            >
              <Text style={styles.courseSelectorText}>{fullStackProgress.activeCourse}</Text>
              <Text style={styles.courseSelectorArrow}>{dropdownOpen ? '▲' : '▼'}</Text>
            </TouchableOpacity>
            {dropdownOpen && (
              <View style={styles.courseDropdown}>
                {FULL_STACK_COURSES.map((course) => {
                  const unlocked = isCourseUnlocked(course, fullStackProgress.hours);
                  const complete = fullStackProgress.hours[course] >= FULL_STACK_COURSE_TARGET_HOURS[course];
                  const selectable = unlocked && (!complete || course === fullStackProgress.activeCourse);
                  return (
                    <TouchableOpacity
                      key={course}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !selectable || progressSaving, selected: course === fullStackProgress.activeCourse }}
                      disabled={!selectable || progressSaving}
                      onPress={() => { void selectFullStackCourse(course); }}
                      style={[styles.courseOption, !selectable && styles.disabled]}
                    >
                      <View style={styles.courseOptionText}>
                        <Text style={styles.courseName}>{course}{complete ? ' · Complete' : ''}</Text>
                        <Text style={styles.courseHours}>
                          {fullStackProgress.hours[course]} / {FULL_STACK_COURSE_TARGET_HOURS[course]} hrs
                        </Text>
                      </View>
                      {!unlocked && <Text style={styles.lockedLabel}>Locked</Text>}
                      {unlocked && complete && <Text style={styles.lockedLabel}>Done</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <Text style={styles.moduleHint}>
              {fullStackProgress.hours[fullStackProgress.activeCourse]} / {FULL_STACK_COURSE_TARGET_HOURS[fullStackProgress.activeCourse]} hours logged
            </Text>
            <View style={styles.courseProgressTrack}>
              <View
                style={[
                  styles.courseProgressFill,
                  {
                    width: `${Math.min(
                      100,
                      fullStackProgress.hours[fullStackProgress.activeCourse]
                        / FULL_STACK_COURSE_TARGET_HOURS[fullStackProgress.activeCourse] * 100,
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>
        )}

        <View style={styles.timelineHeading}>
          <View>
            <Text style={styles.sectionTitle}>TODAY’S TIMELINE</Text>
            <Text style={styles.sectionSub}>{profile.category}{profile.group ? ` · ${profile.group}` : ''}{profile.track ? ` · ${profile.track}` : ''}{profile.stream ? ` · ${profile.stream}` : ''}</Text>
          </View>
          <Text style={styles.timelineDate}>{new Date(now).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
        </View>
        <View style={styles.timeline}>
          {schedule.map((block, index) => {
            const completed = block.status === 'complete';
            const isStudy = block.type === 'study';
            return (
              <View key={block.id} style={styles.timelineRow}>
                <View style={styles.timeColumn}>
                  <Text style={styles.timeText}>{formatBlockTime(block.startMinute, block.durationMinutes).split(' – ')[0]}</Text>
                  <Text style={styles.durationText}>{block.durationMinutes}m</Text>
                </View>
                <View style={styles.timelineRail}>
                  <View style={[styles.timelineDot, isStudy ? styles.studyDot : styles.breakDot, completed && styles.doneDot]} />
                  {index < schedule.length - 1 && <View style={styles.railLine} />}
                </View>
                <View style={[styles.blockCard, !isStudy && styles.breakCard, completed && styles.completedCard]}>
                  <View style={styles.blockHeader}>
                    <View style={styles.blockNameWrap}>
                      <Text style={[styles.blockTitle, completed && styles.completedText]}>{getBlockTitle(block)}</Text>
                      <Text style={styles.blockTime}>{formatBlockTime(block.startMinute, block.durationMinutes)}</Text>
                    </View>
                    {block.status === 'rescheduled' && <Text style={styles.rescheduledBadge}>MOVED</Text>}
                    {completed && <Text style={styles.completedBadge}>DONE</Text>}
                  </View>
                  {!completed && (
                    <View style={styles.actions}>
                      <TouchableOpacity onPress={() => { void completeBlock(block); }} style={styles.completeButton}>
                        <Text style={styles.completeButtonText}>Complete</Text>
                      </TouchableOpacity>
                      {isStudy && (
                        <TouchableOpacity onPress={() => skipBlock(block)} style={styles.skipButton}>
                          <Text style={styles.skipButtonText}>Skip &amp; reschedule</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
        {!!notificationNotice && (
          <View style={styles.notificationNotice}>
            <Text accessibilityRole="alert" style={styles.notice}>{notificationNotice}</Text>
            <View style={styles.notificationActions}>
              <TouchableOpacity onPress={() => { void refreshNotifications(); }} style={styles.notificationAction}>
                <Text style={styles.notificationActionText}>Retry</Text>
              </TouchableOpacity>
              {Platform.OS !== 'web' && (
                <TouchableOpacity onPress={() => { void openNotificationSettings(); }} style={styles.notificationAction}>
                  <Text style={styles.notificationActionText}>Open app settings</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
        {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
        <Text style={styles.footer}>A little progress each day adds up.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 34 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  loadingTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 21, gap: 8 },
  headerCopy: { flex: 1 },
  greeting: { color: colors.accent, fontSize: 10, letterSpacing: 1.5, fontWeight: '800', marginBottom: 6 },
  headerTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { alignItems: 'flex-end', gap: 7 },
  changeButton: { backgroundColor: '#16415A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  changeButtonText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  logoutButton: { backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 7 },
  logoutButtonText: { color: colors.text, fontSize: 10, fontWeight: '700' },
  statsCard: { height: 92, borderRadius: 17, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 17, marginBottom: 16 },
  stat: { minWidth: 82 },
  statNumber: { color: colors.text, fontSize: 23, fontWeight: '800' },
  statTotal: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  statLabel: { color: colors.muted, fontSize: 9, letterSpacing: 0.8, fontWeight: '800', marginTop: 4 },
  statDivider: { width: 1, height: 38, backgroundColor: colors.border, marginHorizontal: 12 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#334155', overflow: 'hidden', marginLeft: 6 },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  activeCard: { padding: 19, backgroundColor: '#12334B', borderRadius: 20, borderColor: '#1C4E6C', borderWidth: 1, marginBottom: 22 },
  activeCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  activeEyebrow: { color: colors.accent, fontSize: 10, letterSpacing: 1.3, fontWeight: '800' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  activeTitle: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 10 },
  activeSub: { color: '#A8C1D0', fontSize: 11, marginTop: 5, lineHeight: 16 },
  countdownRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 19 },
  countdownLabel: { color: '#A8C1D0', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  countdown: { color: colors.text, fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '800', marginTop: 2 },
  voiceButton: { backgroundColor: '#1E4A64', borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', marginBottom: 2 },
  voiceIcon: { color: colors.accent, fontSize: 16, marginRight: 7 },
  voiceLabel: { color: colors.text, fontSize: 11, fontWeight: '700' },
  moduleCard: { padding: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 24 },
  moduleEyebrow: { color: colors.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  moduleTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 8 },
  courseSelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginTop: 13, paddingHorizontal: 13, borderRadius: 11, backgroundColor: '#0F172A', borderWidth: 1, borderColor: colors.border },
  courseSelectorText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  courseSelectorArrow: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  courseDropdown: { marginTop: 6, padding: 5, borderRadius: 11, backgroundColor: '#0F172A', borderWidth: 1, borderColor: colors.border },
  courseOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, paddingHorizontal: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  courseOptionText: { flex: 1 },
  courseName: { color: colors.text, fontSize: 12, fontWeight: '700' },
  courseHours: { color: colors.muted, fontSize: 10, marginTop: 3 },
  lockedLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  moduleHint: { color: colors.muted, fontSize: 10, marginTop: 12 },
  courseProgressTrack: { height: 5, marginTop: 7, borderRadius: 3, backgroundColor: '#334155', overflow: 'hidden' },
  courseProgressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  disabled: { opacity: 0.55 },
  notificationNotice: { padding: 12, marginTop: 6, marginBottom: 8, borderRadius: 12, backgroundColor: '#251D2D', borderWidth: 1, borderColor: '#53354B' },
  notificationActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  notificationAction: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: '#16415A' },
  notificationActionText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  timelineHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 13 },
  sectionTitle: { color: colors.text, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  sectionSub: { color: colors.muted, fontSize: 12, marginTop: 4 },
  timelineDate: { color: colors.muted, fontSize: 11, marginBottom: 2 },
  timeline: { paddingBottom: 5 },
  timelineRow: { flexDirection: 'row', minHeight: 114 },
  timeColumn: { width: 62, paddingTop: 12 },
  timeText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  durationText: { color: colors.muted, fontSize: 10, marginTop: 4 },
  timelineRail: { width: 22, alignItems: 'center' },
  timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 16, zIndex: 1 },
  studyDot: { backgroundColor: colors.accent },
  breakDot: { backgroundColor: '#64748B' },
  doneDot: { backgroundColor: colors.success },
  railLine: { position: 'absolute', top: 24, bottom: -1, width: 1, backgroundColor: colors.border },
  blockCard: { flex: 1, padding: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, marginBottom: 10 },
  breakCard: { backgroundColor: '#182438' },
  completedCard: { opacity: 0.72 },
  blockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  blockNameWrap: { flex: 1 },
  blockTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  blockTime: { color: colors.muted, fontSize: 10, marginTop: 4 },
  completedText: { color: colors.muted },
  rescheduledBadge: { color: colors.accent, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  completedBadge: { color: colors.success, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 11, gap: 8 },
  completeButton: { backgroundColor: '#16415A', borderRadius: 9, paddingHorizontal: 11, paddingVertical: 7 },
  completeButtonText: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  skipButton: { paddingHorizontal: 3, paddingVertical: 7 },
  skipButtonText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  notice: { color: colors.danger, fontSize: 12, lineHeight: 18, marginVertical: 8 },
  footer: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 15 },
});
