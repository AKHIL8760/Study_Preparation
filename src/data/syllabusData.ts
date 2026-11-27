export type StudyCategory = '10th Class' | 'Intermediate' | 'B.Tech' | 'Job Preparation';
export type StudentCategory = Exclude<StudyCategory, 'Job Preparation'>;
export type JobTrack = 'IT' | 'Non-IT' | 'Govt';
export type IntermediateGroup = 'MPC' | 'BiPC' | 'CEC' | 'MEC';
export type BTechStream = 'CSE' | 'ECE' | 'EEE' | 'Mechanical' | 'Civil';

export type CurriculumSelection = {
  group?: IntermediateGroup;
  track?: JobTrack;
  stream?: BTechStream;
  subjects?: string[];
};

export const studentCategories: StudentCategory[] = ['10th Class', 'Intermediate', 'B.Tech'];
export const jobTracks: JobTrack[] = ['IT', 'Non-IT', 'Govt'];
export const intermediateGroups: IntermediateGroup[] = ['MPC', 'BiPC', 'CEC', 'MEC'];
export const btechStreams: BTechStream[] = ['CSE', 'ECE', 'EEE', 'Mechanical', 'Civil'];

export const syllabusData = {
  '10th Class': [
    'Telugu',
    'Hindi',
    'English',
    'Mathematics',
    'Physics & Chemistry',
    'Biology',
    'Social Studies',
  ],
  Intermediate: {
    MPC: ['Mathematics', 'Physics', 'Chemistry', 'English', 'Second Language'],
    BiPC: ['Botany', 'Zoology', 'Physics', 'Chemistry', 'English'],
    CEC: ['Civics', 'Economics', 'Commerce', 'English', 'Second Language'],
    MEC: ['Mathematics', 'Economics', 'Commerce', 'English', 'Second Language'],
  },
  'B.Tech': {
    CSE: [],
    ECE: [],
    EEE: [],
    Mechanical: [],
    Civil: [],
  },
  'Job Preparation': {
    IT: ['Python Programming', 'Aptitude', 'Full Stack Development', 'AI/ML'],
    'Non-IT': ['Core Domain Concepts', 'Analytical Reasoning', 'Business Communication', 'Data Interpretation'],
    Govt: ['Quantitative Aptitude', 'Logical Reasoning', 'General Studies', 'English Language'],
  },
} as const;

export function getSubjects(category: StudyCategory, selection: CurriculumSelection = {}): string[] {
  if (category === '10th Class') {
    return [...syllabusData['10th Class']];
  }

  if (category === 'Intermediate') {
    if (!selection.group) {
      throw new Error('Choose an Intermediate group before continuing.');
    }
    return [...syllabusData.Intermediate[selection.group]];
  }

  if (category === 'B.Tech') {
    if (!selection.stream) {
      throw new Error('Choose a B.Tech stream before continuing.');
    }
    if (!selection.subjects || selection.subjects.length < 3 || selection.subjects.length > 6) {
      throw new Error('Add between 3 and 6 semester subjects for your B.Tech stream.');
    }
    return [...selection.subjects];
  }

  if (!selection.track) {
    throw new Error('Choose a job preparation track before continuing.');
  }
  return [...syllabusData['Job Preparation'][selection.track]];
}
