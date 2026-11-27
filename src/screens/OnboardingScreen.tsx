import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  btechStreams,
  intermediateGroups,
  jobTracks,
  studentCategories,
  type BTechStream,
  type IntermediateGroup,
  type JobTrack,
  type StudyCategory,
} from '../data/syllabusData';
import type { OnboardingScreenProps, UserProfile } from '../navigation';
import { colors } from '../theme';

const USER_KEY = '@study-planner/user';
const PROFILE_KEY = '@study-planner/profile';

const descriptions: Record<StudyCategory, string> = {
  '10th Class': 'Follow your fixed seven-day subject rotation.',
  Intermediate: 'Choose your group to use its exact subject list.',
  'B.Tech': 'Select your stream and add your semester subjects.',
  'Job Preparation': 'Prepare for your next opportunity with a focused track.',
};

const trackDescriptions: Record<JobTrack, string> = {
  IT: 'Programming, aptitude, and full stack development',
  'Non-IT': 'Domain knowledge, analysis, and communication',
  Govt: 'Competitive exam essentials and general studies',
};

export default function OnboardingScreen({ navigation }: OnboardingScreenProps) {
  const [category, setCategory] = useState<StudyCategory | null>(null);
  const [group, setGroup] = useState<IntermediateGroup | null>(null);
  const [track, setTrack] = useState<JobTrack | null>(null);
  const [stream, setStream] = useState<BTechStream | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subjectInput, setSubjectInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const chooseCategory = (value: StudyCategory) => {
    setCategory(value);
    setGroup(null);
    setTrack(null);
    setStream(null);
    setSubjects([]);
    setSubjectInput('');
    setError('');
  };

  const addSubject = () => {
    const subject = subjectInput.trim();
    if (!subject) {
      setError('Enter a subject name first.');
      return;
    }
    if (subjects.length >= 6) {
      setError('You can add up to 6 subjects.');
      return;
    }
    if (subjects.some((item) => item.toLowerCase() === subject.toLowerCase())) {
      setError('That subject is already in your list.');
      return;
    }
    setSubjects([...subjects, subject]);
    setSubjectInput('');
    setError('');
  };

  const continueToDashboard = async () => {
    if (!category) {
      setError('Choose a study category to continue.');
      return;
    }
    if (category === 'Intermediate' && !group) {
      setError('Choose your Intermediate group to continue.');
      return;
    }
    if (category === 'B.Tech' && !stream) {
      setError('Choose your B.Tech stream to continue.');
      return;
    }
    if (category === 'B.Tech' && (subjects.length < 3 || subjects.length > 6)) {
      setError('Add between 3 and 6 semester subjects to continue.');
      return;
    }
    if (category === 'Job Preparation' && !track) {
      setError('Choose your preparation track to continue.');
      return;
    }

    setBusy(true);
    try {
      const userJson = await AsyncStorage.getItem(USER_KEY);
      if (!userJson) throw new Error('Your account could not be found. Please sign in again.');
      const user: { email: string; displayName?: string } = JSON.parse(userJson);
      const profile: UserProfile = {
        email: user.email,
        ...(user.displayName ? { displayName: user.displayName } : {}),
        category,
        ...(category === 'Intermediate' && group ? { group } : {}),
        ...(category === 'Job Preparation' && track ? { track } : {}),
        ...(category === 'B.Tech' && stream ? { stream, subjects } : {}),
      };
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your study preferences.');
    } finally {
      setBusy(false);
    }
  };

  const renderChoices = <T extends string>(
    choices: T[],
    selected: T | null,
    onSelect: (choice: T) => void,
  ) => (
    <View style={styles.choiceGrid}>
      {choices.map((choice) => {
        const isSelected = selected === choice;
        return (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            key={choice}
            onPress={() => { onSelect(choice); setError(''); }}
            style={[styles.choiceCard, isSelected && styles.selectedCard]}
          >
            <Text style={[styles.choiceText, isSelected && styles.selectedText]}>{choice}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.topline}><Text style={styles.step}>01 / 01</Text><Text style={styles.stepLabel}>PERSONALIZE YOUR PLAN</Text></View>
        <Text style={styles.title}>What are you{'\n'}preparing for?</Text>
        <Text style={styles.subtitle}>Select your curriculum details to build a precise daily rotation.</Text>

        <View style={styles.cards}>
          {studentCategories.map((item, index) => {
            const selected = category === item;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected }}
                key={item}
                onPress={() => chooseCategory(item)}
                style={[styles.categoryCard, selected && styles.selectedCard]}
              >
                <View style={[styles.iconBox, selected && styles.selectedIcon]}><Text style={styles.iconText}>{['10', 'II', 'B'][index]}</Text></View>
                <View style={styles.cardCopy}><Text style={styles.cardTitle}>{item}</Text><Text style={styles.cardDescription}>{descriptions[item]}</Text></View>
                <Text style={[styles.chevron, selected && styles.selectedText]}>›</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: category === 'Job Preparation' }}
            onPress={() => chooseCategory('Job Preparation')}
            style={[styles.categoryCard, category === 'Job Preparation' && styles.selectedCard]}
          >
            <View style={[styles.iconBox, category === 'Job Preparation' && styles.selectedIcon]}><Text style={styles.iconText}>✦</Text></View>
            <View style={styles.cardCopy}><Text style={styles.cardTitle}>Job Preparation</Text><Text style={styles.cardDescription}>{descriptions['Job Preparation']}</Text></View>
            <Text style={[styles.chevron, category === 'Job Preparation' && styles.selectedText]}>›</Text>
          </TouchableOpacity>
        </View>

        {category === 'Intermediate' && (
          <View style={styles.selectionSection}>
            <Text style={styles.sectionTitle}>CHOOSE YOUR INTERMEDIATE GROUP</Text>
            {renderChoices(intermediateGroups, group, setGroup)}
          </View>
        )}

        {category === 'B.Tech' && (
          <View style={styles.selectionSection}>
            <Text style={styles.sectionTitle}>CHOOSE YOUR B.TECH STREAM</Text>
            {renderChoices(btechStreams, stream, (value) => {
              setStream(value);
              setSubjects([]);
              setSubjectInput('');
            })}
            {!!stream && (
              <View style={styles.subjectSection}>
                <Text style={styles.subjectHint}>ADD 3–6 SEMESTER SUBJECTS ({subjects.length}/6)</Text>
                <View style={styles.addSubjectRow}>
                  <TextInput
                    accessibilityLabel="Semester subject name"
                    placeholder="e.g. Data Structures"
                    placeholderTextColor={colors.muted}
                    value={subjectInput}
                    onChangeText={setSubjectInput}
                    onSubmitEditing={addSubject}
                    returnKeyType="done"
                    style={styles.subjectInput}
                  />
                  <TouchableOpacity onPress={addSubject} style={styles.addButton}>
                    <Text style={styles.addButtonText}>Add Subject</Text>
                  </TouchableOpacity>
                </View>
                {subjects.map((subject, index) => (
                  <View key={`${subject}-${index}`} style={styles.subjectChip}>
                    <Text style={styles.subjectChipText}>{subject}</Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${subject}`}
                      onPress={() => setSubjects(subjects.filter((_, itemIndex) => itemIndex !== index))}
                      style={styles.removeSubject}
                    >
                      <Text style={styles.removeSubjectText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {category === 'Job Preparation' && (
          <View style={styles.selectionSection}>
            <Text style={styles.sectionTitle}>CHOOSE YOUR TRACK</Text>
            {jobTracks.map((item) => {
              const selected = track === item;
              return (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  key={item}
                  onPress={() => { setTrack(item); setError(''); }}
                  style={[styles.trackCard, selected && styles.selectedCard]}
                >
                  <View style={styles.cardCopy}><Text style={[styles.cardTitle, selected && styles.selectedText]}>{item}</Text><Text style={styles.cardDescription}>{trackDescriptions[item]}</Text></View>
                  <View style={[styles.radio, selected && styles.radioSelected]}>{selected && <View style={styles.radioDot} />}</View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <TouchableOpacity disabled={busy} onPress={continueToDashboard} style={[styles.primaryButton, busy && styles.disabled]}>
          <Text style={styles.primaryButtonText}>{busy ? 'Saving…' : 'Build my study plan'}</Text>
          <Text style={styles.buttonArrow}>→</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 34 },
  topline: { flexDirection: 'row', alignItems: 'center', marginBottom: 25 },
  step: { color: colors.accent, fontSize: 12, fontWeight: '800', marginRight: 10 },
  stepLabel: { color: colors.muted, fontSize: 10, letterSpacing: 1.2, fontWeight: '700' },
  title: { color: colors.text, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 11, marginBottom: 25 },
  cards: { gap: 11 },
  categoryCard: { flexDirection: 'row', alignItems: 'center', minHeight: 82, padding: 14, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  selectedCard: { borderColor: colors.accent, backgroundColor: '#172D40' },
  iconBox: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#29384C' },
  selectedIcon: { backgroundColor: '#16415A' },
  iconText: { color: colors.accent, fontWeight: '800', fontSize: 14 },
  cardCopy: { flex: 1, paddingHorizontal: 13 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  cardDescription: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 26, paddingHorizontal: 3 },
  selectedText: { color: colors.accent },
  selectionSection: { marginTop: 24, gap: 10 },
  sectionTitle: { color: colors.muted, fontSize: 10, letterSpacing: 1, fontWeight: '800', marginBottom: 2 },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  choiceCard: { paddingHorizontal: 17, paddingVertical: 12, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, minWidth: 74, alignItems: 'center' },
  choiceText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  subjectSection: { marginTop: 6, gap: 9 },
  subjectHint: { color: colors.muted, fontSize: 10, letterSpacing: 0.8, fontWeight: '800' },
  addSubjectRow: { flexDirection: 'row', gap: 8 },
  subjectInput: { flex: 1, minWidth: 0, height: 46, color: colors.text, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, fontSize: 13 },
  addButton: { paddingHorizontal: 13, borderRadius: 12, backgroundColor: '#16415A', borderWidth: 1, borderColor: '#245773', alignItems: 'center', justifyContent: 'center' },
  addButtonText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  subjectChip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 13, paddingRight: 8, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  subjectChipText: { color: colors.text, fontSize: 13 },
  removeSubject: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  removeSubjectText: { color: colors.danger, fontSize: 23 },
  trackCard: { minHeight: 68, borderRadius: 15, paddingHorizontal: 15, paddingVertical: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 13 },
  primaryButton: { height: 54, borderRadius: 15, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  primaryButtonText: { color: colors.background, fontSize: 15, fontWeight: '800' },
  buttonArrow: { color: colors.background, fontSize: 20, fontWeight: '800', marginLeft: 9, marginTop: -2 },
  disabled: { opacity: 0.6 },
});
