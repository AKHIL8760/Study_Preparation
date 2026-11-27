import type { CurriculumSelection, JobTrack, StudyCategory, StudentCategory } from '../data/syllabusData';
import { getSubjects } from '../data/syllabusData';
import type { UserProfile } from '../navigation';

export type BlockType = 'study' | 'shortBreak' | 'mealBreak';
export type BlockStatus = 'pending' | 'complete' | 'rescheduled';

export type ScheduleBlock = {
  id: string;
  type: BlockType;
  subject: string;
  startMinute: number;
  durationMinutes: number;
  status: BlockStatus;
};

export const FULL_STACK_STUDY_BLOCK_ID = 'job-study-3';
export const FULL_STACK_COURSES = ['HTML', 'CSS', 'JavaScript', 'React & Backend'] as const;
export type FullStackCourse = typeof FULL_STACK_COURSES[number];

export const FULL_STACK_COURSE_TARGET_HOURS: Record<FullStackCourse, number> = {
  HTML: 10,
  CSS: 14,
  JavaScript: 20,
  'React & Backend': 24,
};

const DAY_START_MINUTE = 9 * 60;

function studyBlock(id: string, subject: string, startMinute: number, durationMinutes: number): ScheduleBlock {
  return { id, type: 'study', subject, startMinute, durationMinutes, status: 'pending' };
}

function breakBlock(id: string, type: Exclude<BlockType, 'study'>, startMinute: number, durationMinutes: number): ScheduleBlock {
  return {
    id,
    type,
    subject: type === 'mealBreak' ? 'Meal break' : 'Short break',
    startMinute,
    durationMinutes,
    status: 'pending',
  };
}

function getRotationIndex(date: Date, subjectCount: number): number {
  const mondayFirstDay = (date.getDay() + 6) % 7;
  return mondayFirstDay % subjectCount;
}

export function generateStudentSchedule(
  category: StudentCategory,
  date = new Date(),
  selection: CurriculumSelection = {},
): ScheduleBlock[] {
  const subjects = getSubjects(category, selection);
  const primarySubject = subjects[getRotationIndex(date, subjects.length)];
  const blocks: ScheduleBlock[] = [];
  let minute = DAY_START_MINUTE;

  for (let index = 0; index < 4; index += 1) {
    blocks.push(studyBlock(`student-study-${index + 1}`, primarySubject, minute, 90));
    minute += 90;
    if (index === 1) {
      blocks.push(breakBlock('student-lunch', 'mealBreak', minute, 45));
      minute += 45;
    } else if (index < 3) {
      blocks.push(breakBlock(`student-break-${index + 1}`, 'shortBreak', minute, 15));
      minute += 15;
    }
  }
  return blocks;
}

export function generateJobPrepSchedule(track: JobTrack, fullStackCourse: FullStackCourse = 'HTML'): ScheduleBlock[] {
  const subjects = getSubjects('Job Preparation', { track });
  const blocks: ScheduleBlock[] = [];
  let minute = DAY_START_MINUTE;

  subjects.forEach((subject, index) => {
    const id = `job-study-${index + 1}`;
    const scheduledSubject = track === 'IT' && index === 2 ? fullStackCourse : subject;
    blocks.push(studyBlock(id, scheduledSubject, minute, 120));
    minute += 120;
    blocks.push(breakBlock(`job-break-${index + 1}`, 'shortBreak', minute, 15));
    minute += 15;
    if (index === 1) {
      blocks.push(breakBlock('job-meal', 'mealBreak', minute, 45));
      minute += 45;
    }
  });
  return blocks;
}

export function generateDailySchedule(
  profile: UserProfile,
  date = new Date(),
  fullStackCourse: FullStackCourse = 'HTML',
): ScheduleBlock[] {
  if (profile.category === 'Job Preparation') {
    if (!profile.track) {
      throw new Error('Choose a job preparation track before continuing.');
    }
    return generateJobPrepSchedule(profile.track, fullStackCourse);
  }
  return generateStudentSchedule(profile.category, date, profile);
}

export function adaptiveReschedule(schedule: ScheduleBlock[], blockId: string): ScheduleBlock[] {
  const skippedIndex = schedule.findIndex((block) => block.id === blockId);
  if (skippedIndex === -1) {
    throw new Error(`Cannot reschedule unknown block "${blockId}".`);
  }
  const skippedBlock = schedule[skippedIndex];
  if (skippedBlock.type !== 'study') {
    throw new Error('Only study blocks can be rescheduled.');
  }
  if (skippedBlock.status === 'complete') {
    throw new Error('Completed study blocks cannot be rescheduled.');
  }

  const remaining = schedule.filter((_, index) => index !== skippedIndex);
  const reordered = [...remaining, { ...skippedBlock, status: 'rescheduled' as const }];
  const firstStartMinute = schedule.reduce((earliest, block) => Math.min(earliest, block.startMinute), DAY_START_MINUTE);
  let minute = firstStartMinute;
  return reordered.map((block) => {
    const updated = { ...block, startMinute: minute };
    minute += block.durationMinutes;
    return updated;
  });
}

export function getBlockDate(date: Date, block: ScheduleBlock): Date {
  const result = new Date(date);
  result.setHours(Math.floor(block.startMinute / 60), block.startMinute % 60, 0, 0);
  return result;
}

export function formatBlockTime(startMinute: number, durationMinutes: number): string {
  const format = (minute: number) => {
    const hours24 = Math.floor(minute / 60) % 24;
    const hours12 = hours24 % 12 || 12;
    const minutes = `${minute % 60}`.padStart(2, '0');
    return `${hours12}:${minutes} ${hours24 < 12 ? 'AM' : 'PM'}`;
  };
  return `${format(startMinute)} – ${format(startMinute + durationMinutes)}`;
}
