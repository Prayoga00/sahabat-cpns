import type { QuestionRecord } from '../types/domain.js';
import { TIU_FIGURAL_QUESTIONS } from './tiu-figural-questions.js';
import { TIU_NUMERIKAL_QUESTIONS } from './tiu-numerikal-questions.js';
import { TIU_VERBAL_QUESTIONS } from './tiu-verbal-questions.js';

export const ALL_TIU_DRIVE_QUESTIONS: QuestionRecord[] = [
  ...TIU_VERBAL_QUESTIONS,
  ...TIU_NUMERIKAL_QUESTIONS,
  ...TIU_FIGURAL_QUESTIONS,
];

export { TIU_VERBAL_QUESTIONS, TIU_NUMERIKAL_QUESTIONS, TIU_FIGURAL_QUESTIONS };
