import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type {
  BTechStream,
  IntermediateGroup,
  JobTrack,
  StudyCategory,
} from './data/syllabusData';

export type RootStackParamList = {
  Login: undefined;
  Onboarding: undefined;
  Dashboard: undefined;
};

export type UserProfile = {
  email: string;
  displayName?: string;
  category: StudyCategory;
  group?: IntermediateGroup;
  track?: JobTrack;
  stream?: BTechStream;
  subjects?: string[];
};

export type LoginScreenProps = NativeStackScreenProps<RootStackParamList, 'Login'>;
export type OnboardingScreenProps = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;
export type DashboardScreenProps = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;
