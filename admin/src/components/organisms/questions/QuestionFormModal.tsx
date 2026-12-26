'use client';

import React, { useEffect, useState } from 'react';
import {
  AptitudeSection,
  BatchDTO,
  DebugHintDTO,
  DepartmentDTO,
  DifficultyLevel,
  OrganizationDTO,
  ProgrammingLanguage,
  QuestionDTO,
  QuestionSubType,
  ROUND_ALLOWED_SUBTYPES,
  ROUND_LABELS,
  RoundType,
  SubQuestionDTO,
  TestCaseDTO,
} from '@mock/types';
import { Button, FormField, Input, Modal, Select, useToast } from '@mock/ui';
import { QuestionMutationPayload, questionsService } from '@/services/questions.service';
import { CascadingScopeFields, ScopeValue } from './CascadingScopeFields';
import { McqOptionsBuilder } from './McqOptionsBuilder';
import { MediaUploadField } from './MediaUploadField';
import { DebuggingCodeSection, StarterCodeTabsEditor } from './StarterCodeEditor';
import { SubQuestionsBuilder } from './SubQuestionsBuilder';
import { TestCasesBuilder } from './TestCasesBuilder';

const SUBTYPE_LABELS: Record<QuestionSubType, string> = {
  [QuestionSubType.LISTENING]: 'Listening (Audio Clip + Questions)',
  [QuestionSubType.READING]: 'Reading (Passage + Questions)',
  [QuestionSubType.SPEAKING]: 'Speaking (Audio Response)',
  [QuestionSubType.WRITING]: 'Writing (Email / Essay / Letter)',
  [QuestionSubType.GD_TOPIC]: 'GD Topic',
  [QuestionSubType.MCQ]: 'Technical MCQ',
  [QuestionSubType.CODING]: 'Coding Problem',
  [QuestionSubType.DEBUGGING]: 'Debugging Task',
  [QuestionSubType.AI_CODING]: 'AI-Assisted Coding',
  [QuestionSubType.APTITUDE]: 'Aptitude MCQ',
};

const ROUND_HINTS: Record<RoundType, string> = {
  [RoundType.COMMUNICATION]: 'Choose Listening, Reading, Speaking, or Writing.',
  [RoundType.GROUP_DISCUSSION]: 'Create a discussion topic for Round 2 LiveKit rooms.',
  [RoundType.TECHNICAL]: 'Choose Technical MCQ or Coding Problem.',
  [RoundType.DEBUGGING]: 'Provide buggy starter code, reference solution, and test cases.',
  [RoundType.AI_CODING]: 'Provide engineering spec, optional AI trap, and test cases.',
  [RoundType.APTITUDE]: 'Create Quant, Logical, Verbal, or Data Interpretation questions.',
};

const GD_CATEGORIES = [
  'Technology',
  'Ethics',
  'Workplace',
  'Business',
  'Policy & Society',
  'Current Affairs',
];

export const QuestionFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  editingQuestion: QuestionDTO | null;
  defaultRound: RoundType;
  defaultScope: ScopeValue;
  orgs: OrganizationDTO[];
  departments: DepartmentDTO[];
  batches: BatchDTO[];
  onSaved: () => Promise<void>;
}> = ({
  open,
  onClose,
  editingQuestion,
  defaultRound,
  defaultScope,
  orgs,
  departments,
  batches,
  onSaved,
}) => {
  const { pushToast } = useToast();

  const [saving, setSaving] = useState(false);
  const [saveAsNewVersion, setSaveAsNewVersion] = useState(false);

  // Common Form State
  const [roundType, setRoundType] = useState<RoundType>(RoundType.TECHNICAL);
  const [subType, setSubType] = useState<QuestionSubType>(QuestionSubType.MCQ);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(DifficultyLevel.MEDIUM);
  const [topicsText, setTopicsText] = useState('');
  const [marks, setMarks] = useState('2');
  const [negativeMarks, setNegativeMarks] = useState('0');
  const [questionScope, setQuestionScope] = useState<ScopeValue>({
    orgId: '',
    departmentId: '',
    batchId: '',
  });

  // Round 1 (LSRW) + Image Asset State
  const [audioAssetId, setAudioAssetId] = useState('');
  const [imageAssetId, setImageAssetId] = useState('');
  const [maxPlays, setMaxPlays] = useState('2');
  const [passage, setPassage] = useState('');
  const [prepSeconds, setPrepSeconds] = useState('15');
  const [durationSeconds, setDurationSeconds] = useState('60');
  const [wordLimitMin, setWordLimitMin] = useState('60');
  const [wordLimitMax, setWordLimitMax] = useState('250');
  const [subQuestions, setSubQuestions] = useState<SubQuestionDTO[]>([
    {
      id: 'sq-1',
      prompt: '',
      questionKind: 'MCQ',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswer: 'Option A',
      marks: 2,
    },
  ]);

  // Round 2 (GD) State
  const [gdCategory, setGdCategory] = useState('Technology');

  // Round 3A & 6 (MCQ / Aptitude) State
  const [section, setSection] = useState('QUANT');
  const [mcqOptions, setMcqOptions] = useState<string[]>([
    'Option A',
    'Option B',
    'Option C',
    'Option D',
  ]);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');

  // Round 3B, 4, 5 (Coding / Debugging / AI Coding) State
  const [constraints, setConstraints] = useState('');
  const [timeLimitMs, setTimeLimitMs] = useState('2000');
  const [memoryLimitMb, setMemoryLimitMb] = useState('256');
  const [complexityNotes, setComplexityNotes] = useState('');
  const [starterCodeByLang, setStarterCodeByLang] = useState<
    Partial<Record<ProgrammingLanguage, string>>
  >({});
  const [sampleCases, setSampleCases] = useState<TestCaseDTO[]>([
    { input: '', expectedOutput: '', isHidden: false },
  ]);
  const [hiddenCases, setHiddenCases] = useState<TestCaseDTO[]>([
    { input: '', expectedOutput: '', isHidden: true },
  ]);

  // Round 4 (Debugging) State
  const [language, setLanguage] = useState<ProgrammingLanguage>(ProgrammingLanguage.PYTHON);
  const [buggyCode, setBuggyCode] = useState('');
  const [fixedReferenceCode, setFixedReferenceCode] = useState('');
  const [knownBugsCount, setKnownBugsCount] = useState('1');
  const [hints, setHints] = useState<DebugHintDTO[]>([{ text: '', penalty: 2 }]);

  // Round 5 (AI Coding) State
  const [specText, setSpecText] = useState('');
  const [hasDeliberateTrap, setHasDeliberateTrap] = useState(false);
  const [trapDescription, setTrapDescription] = useState('');

  const applyRoundDefaults = (nextRound: RoundType, nextSubOverride?: QuestionSubType) => {
    setRoundType(nextRound);
    const allowed = ROUND_ALLOWED_SUBTYPES[nextRound];
    const nextSub =
      nextSubOverride && allowed.includes(nextSubOverride) ? nextSubOverride : allowed[0];
    setSubType(nextSub);

    if (nextRound === RoundType.APTITUDE) {
      setSection(AptitudeSection.QUANT);
      setMarks('2');
      setNegativeMarks('0.5');
    } else if (nextRound === RoundType.TECHNICAL) {
      setSection('DSA');
      setMarks(nextSub === QuestionSubType.CODING ? '20' : '2');
      setNegativeMarks(nextSub === QuestionSubType.CODING ? '0' : '0.5');
    } else if (nextRound === RoundType.COMMUNICATION) {
      setMarks(
        nextSub === QuestionSubType.SPEAKING || nextSub === QuestionSubType.WRITING ? '25' : '4'
      );
      setNegativeMarks('0');
    } else if (nextRound === RoundType.GROUP_DISCUSSION) {
      setMarks('30');
      setNegativeMarks('0');
    } else if (nextRound === RoundType.DEBUGGING) {
      setMarks('15');
      setNegativeMarks('0');
    } else if (nextRound === RoundType.AI_CODING) {
      setMarks('100');
      setNegativeMarks('0');
    }
  };

  useEffect(() => {
    if (!open) return;
    setSaveAsNewVersion(false);

    if (editingQuestion) {
      const q = editingQuestion;
      setRoundType(q.roundType);
      const allowed = ROUND_ALLOWED_SUBTYPES[q.roundType];
      setSubType(allowed.includes(q.subType) ? q.subType : allowed[0]);
      setTitle(q.title);
      setPrompt(q.prompt);
      setDifficulty(q.difficulty);
      setTopicsText(q.topics.join(', '));
      setMarks(String(q.marks));
      setNegativeMarks(String(q.negativeMarks));
      setSection(q.section ?? (q.roundType === RoundType.APTITUDE ? AptitudeSection.QUANT : 'DSA'));
      setMcqOptions(
        q.options && q.options.length > 0 ? q.options : ['Option A', 'Option B', 'Option C', 'Option D']
      );
      setCorrectIndex(q.correctOptionIndex ?? 0);
      setExplanation(q.explanation ?? '');
      setAudioAssetId(q.audioAssetId ?? '');
      setImageAssetId(q.imageAssetId ?? '');
      setMaxPlays(String(q.maxPlays ?? 2));
      setPassage(q.passage ?? '');
      setPrepSeconds(String(q.prepSeconds ?? 15));
      setDurationSeconds(String(q.durationSeconds ?? 60));
      setWordLimitMin(String(q.wordLimitMin ?? 60));
      setWordLimitMax(String(q.wordLimitMax ?? 250));
      setSubQuestions(
        q.subQuestions && q.subQuestions.length > 0
          ? q.subQuestions
          : [
              {
                id: 'sq-1',
                prompt: '',
                questionKind: 'MCQ',
                options: ['Option A', 'Option B', 'Option C', 'Option D'],
                correctAnswer: 'Option A',
                marks: 2,
              },
            ]
      );
      setGdCategory(q.gdCategory ?? 'Technology');
      setConstraints(q.constraints ?? '');
      setTimeLimitMs(String(q.timeLimitMs ?? 2000));
      setMemoryLimitMb(String(q.memoryLimitMb ?? 256));
      setComplexityNotes(q.complexityNotes ?? '');
      setStarterCodeByLang(q.starterCodeByLang ?? {});
      setSampleCases(
        q.sampleCases && q.sampleCases.length > 0
          ? q.sampleCases
          : [{ input: '', expectedOutput: '', isHidden: false }]
      );
      setHiddenCases(
        q.hiddenCases && q.hiddenCases.length > 0
          ? q.hiddenCases
          : [{ input: '', expectedOutput: '', isHidden: true }]
      );
      setLanguage(q.language ?? ProgrammingLanguage.PYTHON);
      setBuggyCode(q.buggyCode ?? '');
      setFixedReferenceCode(q.fixedReferenceCode ?? '');
      setKnownBugsCount(String(q.knownBugsCount ?? 1));
      setHints(q.hints && q.hints.length > 0 ? q.hints : [{ text: '', penalty: 2 }]);
      setSpecText(q.specText ?? '');
      setHasDeliberateTrap(Boolean(q.hasDeliberateTrap));
      setTrapDescription(q.trapDescription ?? '');
      setQuestionScope({
        orgId: q.orgId ?? '',
        departmentId: q.departmentId ?? '',
        batchId: q.batchId ?? '',
      });
    } else {
      setTitle('');
      setPrompt('');
      setDifficulty(DifficultyLevel.MEDIUM);
      setTopicsText('');
      setMcqOptions(['Option A', 'Option B', 'Option C', 'Option D']);
      setCorrectIndex(0);
      setExplanation('');
      setAudioAssetId('');
      setImageAssetId('');
      setMaxPlays('2');
      setPassage('');
      setPrepSeconds('15');
      setDurationSeconds('60');
      setWordLimitMin('60');
      setWordLimitMax('250');
      setSubQuestions([
        {
          id: 'sq-1',
          prompt: '',
          questionKind: 'MCQ',
          options: ['Option A', 'Option B', 'Option C', 'Option D'],
          correctAnswer: 'Option A',
          marks: 2,
        },
      ]);
      setGdCategory('Technology');
      setConstraints('');
      setTimeLimitMs('2000');
      setMemoryLimitMb('256');
      setComplexityNotes('');
      setStarterCodeByLang({});
      setSampleCases([{ input: '', expectedOutput: '', isHidden: false }]);
      setHiddenCases([{ input: '', expectedOutput: '', isHidden: true }]);
      setLanguage(ProgrammingLanguage.PYTHON);
      setBuggyCode('');
      setFixedReferenceCode('');
      setKnownBugsCount('1');
      setHints([{ text: '', penalty: 2 }]);
      setSpecText('');
      setHasDeliberateTrap(false);
      setTrapDescription('');
      setQuestionScope(defaultScope);
      applyRoundDefaults(defaultRound);
    }
  }, [open, editingQuestion, defaultRound, defaultScope]);

  const handleSubTypeChange = (nextSub: QuestionSubType) => {
    setSubType(nextSub);
    if (roundType === RoundType.TECHNICAL) {
      setMarks(nextSub === QuestionSubType.CODING ? '20' : '2');
      setNegativeMarks(nextSub === QuestionSubType.CODING ? '0' : '0.5');
    } else if (roundType === RoundType.COMMUNICATION) {
      setMarks(
        nextSub === QuestionSubType.SPEAKING || nextSub === QuestionSubType.WRITING ? '25' : '4'
      );
      setNegativeMarks('0');
    }
  };

  const allowedSubTypes = ROUND_ALLOWED_SUBTYPES[roundType];
  const hasMultipleSubTypes = allowedSubTypes.length > 1;
  const subQuestionsTotalMarks = subQuestions.reduce(
    (sum, sq) => sum + (Number(sq.marks) || 0),
    0
  );

  const isListening = subType === QuestionSubType.LISTENING;
  const isReading = subType === QuestionSubType.READING;
  const isSpeaking = subType === QuestionSubType.SPEAKING;
  const isWriting = subType === QuestionSubType.WRITING;
  const isGD = subType === QuestionSubType.GD_TOPIC;
  const isMcqOrAptitude = subType === QuestionSubType.MCQ || subType === QuestionSubType.APTITUDE;
  const isCodeRound =
    subType === QuestionSubType.CODING ||
    subType === QuestionSubType.DEBUGGING ||
    subType === QuestionSubType.AI_CODING;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resolvedPrompt = isListening
        ? prompt.trim() || 'Listen to the audio clip and answer the questions below.'
        : isReading
          ? 'Read the passage carefully and answer the questions below.'
          : prompt.trim();

      const resolvedMarks =
        isListening || isReading
          ? subQuestionsTotalMarks || 1
          : isSpeaking || isWriting
            ? 25
            : isGD
              ? 30
              : Number(marks) || 1;

      const resolvedTopics = isMcqOrAptitude
        ? section.trim()
          ? [section.trim()]
          : []
        : isGD
          ? [gdCategory.trim() || 'General']
          : isCodeRound
            ? topicsText
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
            : [];

      const payload: QuestionMutationPayload = {
        roundType,
        subType,
        title: title.trim(),
        prompt: resolvedPrompt,
        difficulty: isGD ? DifficultyLevel.MEDIUM : difficulty,
        topics: resolvedTopics,
        marks: resolvedMarks,
        negativeMarks: isMcqOrAptitude ? Number(negativeMarks) || 0 : 0,
        orgId: questionScope.orgId || null,
        departmentId: questionScope.departmentId || null,
        batchId: questionScope.batchId || null,
      };

      // Round 1 (Listening & Reading)
      if (isListening || isReading) {
        const cleanSubs = subQuestions
          .filter((sq) => sq.prompt.trim() && sq.correctAnswer.trim())
          .map((sq, idx) => ({
            id: sq.id || `sq-${idx + 1}`,
            prompt: sq.prompt.trim(),
            questionKind: sq.questionKind,
            options:
              sq.questionKind === 'MCQ'
                ? (sq.options ?? []).map((o) => o.trim()).filter(Boolean)
                : sq.questionKind === 'TRUE_FALSE'
                  ? ['True', 'False']
                  : undefined,
            correctAnswer: sq.correctAnswer.trim(),
            marks: Number(sq.marks) || 1,
          }));

        if (cleanSubs.length === 0) {
          pushToast('Add at least one comprehension question with prompt and answer', 'error');
          setSaving(false);
          return;
        }
        payload.subQuestions = cleanSubs;

        if (isListening) {
          payload.maxPlays = Number(maxPlays) || 2;
          payload.audioAssetId = audioAssetId.trim() || (editingQuestion ? null : undefined);
        } else {
          if (!passage.trim()) {
            pushToast('Reading passage is required for READING questions', 'error');
            setSaving(false);
            return;
          }
          payload.passage = passage.trim();
        }
      } else if (editingQuestion?.audioAssetId) {
        payload.audioAssetId = null;
      }

      // Round 1 (Speaking)
      if (isSpeaking) {
        payload.prepSeconds = Number(prepSeconds) || 15;
        payload.durationSeconds = Number(durationSeconds) || 60;
        payload.imageAssetId = imageAssetId.trim() || (editingQuestion ? null : undefined);
      }

      // Round 1 (Writing)
      if (isWriting) {
        payload.wordLimitMin = Number(wordLimitMin) || 0;
        payload.wordLimitMax = Number(wordLimitMax) || 250;
      }

      // Round 2 (GD)
      if (isGD) {
        payload.gdCategory = gdCategory.trim() || 'General';
      }

      // Round 3A & Round 6 (MCQ / Aptitude)
      if (isMcqOrAptitude) {
        const cleanedOptions = mcqOptions.map((o) => o.trim()).filter(Boolean);
        if (cleanedOptions.length < 2) {
          pushToast('Provide at least 2 non-empty answer options', 'error');
          setSaving(false);
          return;
        }
        const safeIdx = Math.min(Math.max(0, correctIndex), cleanedOptions.length - 1);
        payload.section = section.trim() || undefined;
        payload.options = cleanedOptions;
        payload.correctOptionIndex = safeIdx;
        payload.imageAssetId = imageAssetId.trim() || (editingQuestion ? null : undefined);
        if (explanation.trim()) payload.explanation = explanation.trim();
      } else if (!isSpeaking && editingQuestion?.imageAssetId) {
        payload.imageAssetId = null;
      }

      // Round 3B, 4, 5 (Coding / Debugging / AI Coding)
      if (isCodeRound) {
        payload.sampleCases = sampleCases
          .filter((c) => c.expectedOutput.trim())
          .map((c) => ({ input: c.input, expectedOutput: c.expectedOutput, isHidden: false }));
        payload.hiddenCases = hiddenCases
          .filter((c) => c.expectedOutput.trim())
          .map((c) => ({ input: c.input, expectedOutput: c.expectedOutput, isHidden: true }));
        payload.timeLimitMs = Number(timeLimitMs) || 2000;
        payload.memoryLimitMb = Number(memoryLimitMb) || 256;
        if (constraints.trim()) payload.constraints = constraints.trim();
        if (complexityNotes.trim()) payload.complexityNotes = complexityNotes.trim();
      }

      if (subType === QuestionSubType.CODING || subType === QuestionSubType.AI_CODING) {
        const cleanStarter: Partial<Record<ProgrammingLanguage, string>> = {};
        for (const [k, v] of Object.entries(starterCodeByLang)) {
          if (typeof v === 'string' && v.trim()) {
            cleanStarter[k as ProgrammingLanguage] = v;
          }
        }
        if (Object.keys(cleanStarter).length > 0) {
          payload.starterCodeByLang = cleanStarter;
        }
      }

      if (subType === QuestionSubType.DEBUGGING) {
        if (!buggyCode.trim()) {
          pushToast('Initial buggy code is required for Round 4 Debugging', 'error');
          setSaving(false);
          return;
        }
        payload.language = language;
        payload.buggyCode = buggyCode;
        if (fixedReferenceCode.trim()) payload.fixedReferenceCode = fixedReferenceCode;
        payload.knownBugsCount = Number(knownBugsCount) || 1;
        payload.hints = hints
          .filter((h) => h.text.trim())
          .map((h) => ({ text: h.text.trim(), penalty: Number(h.penalty) || 1 }));
      }

      if (subType === QuestionSubType.AI_CODING) {
        if (specText.trim()) payload.specText = specText.trim();
        payload.hasDeliberateTrap = hasDeliberateTrap;
        if (hasDeliberateTrap && trapDescription.trim()) {
          payload.trapDescription = trapDescription.trim();
        }
      }

      if (editingQuestion) {
        if (saveAsNewVersion) {
          const nextVer = await questionsService.updateAsNewVersion(editingQuestion.id, payload);
          pushToast(`Saved as version v${nextVer.version}`, 'success');
        } else {
          await questionsService.updateInPlace(editingQuestion.id, payload);
          pushToast('Question updated successfully', 'success');
        }
      } else {
        await questionsService.create({
          ...payload,
          orgId: questionScope.orgId || undefined,
          departmentId: questionScope.departmentId || undefined,
          batchId: questionScope.batchId || undefined,
        });
        pushToast(`Created R${roundType} (${subType}) question`, 'success');
      }

      onClose();
      await onSaved();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save question', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingQuestion
          ? `Edit R${roundType}: ${ROUND_LABELS[roundType]} (v${editingQuestion.version})`
          : `Create R${roundType}: ${ROUND_LABELS[roundType]} Question`
      }
      description={ROUND_HINTS[roundType]}
      className="max-w-3xl"
    >
      <form onSubmit={handleSave} className="flex max-h-[80vh] flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          <CascadingScopeFields
            idPrefix="q-scope"
            orgs={orgs}
            departments={departments}
            batches={batches}
            value={questionScope}
            onChange={setQuestionScope}
          />

          {/* Round + Conditional Question Type (only if round has multiple types) + Difficulty (unless R2 GD) */}
          <div
            className={`grid gap-3 ${
              hasMultipleSubTypes
                ? 'sm:grid-cols-3'
                : isGD
                  ? 'sm:grid-cols-1'
                  : 'sm:grid-cols-2'
            }`}
          >
            <FormField label="Round" htmlFor="q-round">
              <Select
                id="q-round"
                value={String(roundType)}
                onChange={(e) => applyRoundDefaults(Number(e.target.value) as RoundType)}
              >
                {(Object.values(RoundType).filter((v) => typeof v === 'number') as RoundType[]).map(
                  (r) => (
                    <option key={r} value={r}>
                      R{r}: {ROUND_LABELS[r]}
                    </option>
                  )
                )}
              </Select>
            </FormField>

            {hasMultipleSubTypes && (
              <FormField label="Question Type" htmlFor="q-subtype">
                <Select
                  id="q-subtype"
                  value={subType}
                  onChange={(e) => handleSubTypeChange(e.target.value as QuestionSubType)}
                >
                  {allowedSubTypes.map((st) => (
                    <option key={st} value={st}>
                      {SUBTYPE_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}

            {!isGD && (
              <FormField label="Difficulty" htmlFor="q-diff">
                <Select
                  id="q-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                >
                  {Object.values(DifficultyLevel).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
          </div>

          <FormField
            label={isGD ? 'GD Topic Title' : 'Question Title'}
            htmlFor="q-title"
            required
          >
            <Input
              id="q-title"
              placeholder={
                isGD
                  ? 'e.g. AI Pair Programming in Campus Hiring'
                  : isListening
                    ? 'e.g. Client Status Call Comprehension'
                    : isSpeaking
                      ? 'e.g. Introduce Yourself / Describe Workspace'
                      : isWriting
                        ? 'e.g. Project Delay Escalation Email'
                        : roundType === RoundType.APTITUDE
                          ? 'e.g. Profit Percentage Calculation'
                          : 'Short descriptive title'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </FormField>

          {/* Show prompt only where the subtype needs a prompt statement (hidden for Reading since Reading has Passage; optional single-line for Listening) */}
          {!isReading && !isListening && (
            <FormField
              label={
                isGD
                  ? 'Discussion Prompt / Case Scenario'
                  : isSpeaking
                    ? 'Speaking Prompt'
                    : isWriting
                      ? 'Email / Essay / Letter Task Prompt'
                      : 'Problem Statement / Question'
              }
              htmlFor="q-prompt"
              required
            >
              <textarea
                id="q-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Enter question statement or task instructions..."
                required
                className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
            </FormField>
          )}

          {/* MCQ / Aptitude: Marks + Negative Marks */}
          {isMcqOrAptitude && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Marks" htmlFor="q-marks">
                <Input
                  id="q-marks"
                  type="number"
                  step="0.5"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                />
              </FormField>
              <FormField label="Negative Marks" htmlFor="q-neg">
                <Input
                  id="q-neg"
                  type="number"
                  step="0.25"
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(e.target.value)}
                />
              </FormField>
            </div>
          )}

          {/* Coding / Debugging / AI Coding: Topics + Marks (no negative marks) */}
          {isCodeRound && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Topics (comma-separated)" htmlFor="q-topics">
                <Input
                  id="q-topics"
                  placeholder="Arrays, Hashing, DP"
                  value={topicsText}
                  onChange={(e) => setTopicsText(e.target.value)}
                />
              </FormField>
              <FormField label="Max Score (Marks)" htmlFor="q-marks">
                <Input
                  id="q-marks"
                  type="number"
                  step="1"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                />
              </FormField>
            </div>
          )}

          {/* ================= ROUND 1: LISTENING ================= */}
          {isListening && (
            <div className="space-y-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <MediaUploadField
                kind="audio"
                category="LISTENING_AUDIO"
                label="Upload Audio Clip"
                helperText="MP3, WAV, OGG, M4A, or WebM (max 25 MB)"
                value={audioAssetId}
                onChange={setAudioAssetId}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="Max Plays Allowed" htmlFor="q-maxplays">
                  <Input
                    id="q-maxplays"
                    type="number"
                    min={1}
                    max={10}
                    value={maxPlays}
                    onChange={(e) => setMaxPlays(e.target.value)}
                  />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Instructions (Optional)" htmlFor="q-inst">
                    <Input
                      id="q-inst"
                      placeholder="Listen to the audio clip and answer the questions below."
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                  </FormField>
                </div>
              </div>

              <SubQuestionsBuilder subQuestions={subQuestions} onChange={setSubQuestions} />
            </div>
          )}

          {/* ================= ROUND 1: READING ================= */}
          {isReading && (
            <div className="space-y-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <FormField label="Reading Passage" htmlFor="q-passage" required>
                <div className="space-y-1">
                  <textarea
                    id="q-passage"
                    rows={5}
                    value={passage}
                    onChange={(e) => setPassage(e.target.value)}
                    placeholder="Paste the reading comprehension passage here..."
                    className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  />
                  <p className="text-[11px] text-zinc-500">
                    Word count: {passage.trim() ? passage.trim().split(/\s+/).length : 0} words
                  </p>
                </div>
              </FormField>

              <SubQuestionsBuilder subQuestions={subQuestions} onChange={setSubQuestions} />
            </div>
          )}

          {/* ================= ROUND 1: SPEAKING ================= */}
          {isSpeaking && (
            <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <MediaUploadField
                kind="image"
                category="PROMPT_IMAGE"
                label="Prompt Image (Optional — for Describe-an-Image tasks)"
                helperText="Displayed to students while preparing and recording"
                value={imageAssetId}
                onChange={setImageAssetId}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Preparation Time (sec)" htmlFor="q-prep">
                  <Input
                    id="q-prep"
                    type="number"
                    min={0}
                    value={prepSeconds}
                    onChange={(e) => setPrepSeconds(e.target.value)}
                  />
                </FormField>
                <FormField label="Recording Duration (sec)" htmlFor="q-dur">
                  <Input
                    id="q-dur"
                    type="number"
                    min={10}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(e.target.value)}
                  />
                </FormField>
              </div>
            </div>
          )}

          {/* ================= ROUND 1: WRITING ================= */}
          {isWriting && (
            <div className="grid gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60 sm:grid-cols-2">
              <FormField label="Minimum Words" htmlFor="q-wmin">
                <Input
                  id="q-wmin"
                  type="number"
                  min={0}
                  value={wordLimitMin}
                  onChange={(e) => setWordLimitMin(e.target.value)}
                />
              </FormField>
              <FormField label="Maximum Words" htmlFor="q-wmax">
                <Input
                  id="q-wmax"
                  type="number"
                  min={10}
                  value={wordLimitMax}
                  onChange={(e) => setWordLimitMax(e.target.value)}
                />
              </FormField>
            </div>
          )}

          {/* ================= ROUND 2: GD TOPIC ================= */}
          {isGD && (
            <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <FormField label="GD Topic Category" htmlFor="q-gdcat">
                <Input
                  id="q-gdcat"
                  placeholder="Technology, Ethics, Workplace..."
                  value={gdCategory}
                  onChange={(e) => setGdCategory(e.target.value)}
                />
              </FormField>
              <div className="flex flex-wrap gap-1.5">
                {GD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGdCategory(cat)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      gdCategory === cat
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ================= ROUND 3A & ROUND 6: MCQ / APTITUDE ================= */}
          {isMcqOrAptitude && (
            <McqOptionsBuilder
              roundType={roundType}
              section={section}
              onSectionChange={setSection}
              options={mcqOptions}
              onOptionsChange={setMcqOptions}
              correctIndex={correctIndex}
              onCorrectIndexChange={setCorrectIndex}
              explanation={explanation}
              onExplanationChange={setExplanation}
              imageAssetId={imageAssetId}
              onImageAssetIdChange={setImageAssetId}
            />
          )}

          {/* ================= ROUND 5: AI-ASSISTED SPEC & TRAP ================= */}
          {subType === QuestionSubType.AI_CODING && (
            <div className="space-y-3 rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
              <FormField
                label="Detailed Engineering Spec"
                htmlFor="q-spec"
              >
                <textarea
                  id="q-spec"
                  rows={3}
                  value={specText}
                  onChange={(e) => setSpecText(e.target.value)}
                  placeholder="Input/output format and edge-case rules..."
                  className="w-full rounded-xl border border-zinc-200 bg-white p-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                />
              </FormField>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={hasDeliberateTrap}
                  onChange={(e) => setHasDeliberateTrap(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                Include deliberate AI edge-case trap
              </label>

              {hasDeliberateTrap && (
                <FormField label="Trap Description (Evaluator Notes)" htmlFor="q-trap">
                  <Input
                    id="q-trap"
                    placeholder="e.g. Naive LLM code divides by zero when capacity=0"
                    value={trapDescription}
                    onChange={(e) => setTrapDescription(e.target.value)}
                  />
                </FormField>
              )}
            </div>
          )}

          {/* ================= ROUND 4: DEBUGGING CODE & HINTS ================= */}
          {subType === QuestionSubType.DEBUGGING && (
            <DebuggingCodeSection
              language={language}
              onLanguageChange={setLanguage}
              knownBugsCount={knownBugsCount}
              onKnownBugsCountChange={setKnownBugsCount}
              buggyCode={buggyCode}
              onBuggyCodeChange={setBuggyCode}
              fixedReferenceCode={fixedReferenceCode}
              onFixedReferenceCodeChange={setFixedReferenceCode}
              hints={hints}
              onHintsChange={setHints}
            />
          )}

          {/* ================= ROUND 3B & 5: STARTER CODE TABS ================= */}
          {(subType === QuestionSubType.CODING || subType === QuestionSubType.AI_CODING) && (
            <StarterCodeTabsEditor
              starterCodeByLang={starterCodeByLang}
              onChange={setStarterCodeByLang}
            />
          )}

          {/* ================= ROUND 3B, 4, 5: TEST CASES & LIMITS ================= */}
          {isCodeRound && (
            <TestCasesBuilder
              constraints={constraints}
              onConstraintsChange={setConstraints}
              timeLimitMs={timeLimitMs}
              onTimeLimitMsChange={setTimeLimitMs}
              memoryLimitMb={memoryLimitMb}
              onMemoryLimitMbChange={setMemoryLimitMb}
              complexityNotes={complexityNotes}
              onComplexityNotesChange={setComplexityNotes}
              sampleCases={sampleCases}
              onSampleCasesChange={setSampleCases}
              hiddenCases={hiddenCases}
              onHiddenCasesChange={setHiddenCases}
            />
          )}

          {editingQuestion && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium dark:border-zinc-800">
              <input
                type="checkbox"
                checked={saveAsNewVersion}
                onChange={(e) => setSaveAsNewVersion(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              Save changes as a new version (v{editingQuestion.version + 1}) instead of overwriting v
              {editingQuestion.version}
            </label>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="secondary" loading={saving}>
            {editingQuestion
              ? saveAsNewVersion
                ? `Save as v${editingQuestion.version + 1}`
                : 'Save Changes'
              : hasMultipleSubTypes
                ? `Create R${roundType} (${subType}) Question`
                : `Create R${roundType} Question`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
