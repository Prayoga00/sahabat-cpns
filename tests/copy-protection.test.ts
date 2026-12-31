import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AnswerReviewCard } from '../src/app/components/AnswerReviewCard.js';
import {
  COPY_PROTECTION_MESSAGE,
  CopyProtectedContent,
  isBlockedCopyShortcut,
} from '../src/app/components/CopyProtectedContent.js';
import { QuestionStimulus } from '../src/app/components/QuestionStimulus.js';
import type { AnswerReviewItem } from '../src/types/api.js';

const SAMPLE_REVIEW_ITEM: AnswerReviewItem = {
  questionId: 'q-copy-test-1',
  questionNumber: 1,
  category: 'TWK',
  topicSlug: 'twk-nasionalisme',
  topicName: 'Nasionalisme',
  subTopicTag: 'Implementasi Nilai Kebangsaan',
  questionText: 'Manakah sikap yang paling mencerminkan semangat nasionalisme dalam pelayanan publik?',
  imageUrl: '/assets/diagram-sample.svg',
  selectedOption: 'B',
  isDoubtful: false,
  timeSpentSec: 42,
  awardedScore: 0,
  maxQuestionScore: 5,
  isCorrect: false,
  explanationMarkdown: '**Pembahasan:** Mengutamakan kepentingan umum serta keadilan pelayanan tanpa diskriminasi.',
  options: [
    {
      key: 'A',
      text: 'Melayani masyarakat secara adil tanpa membedakan latar belakang.',
      isCorrect: true,
      scoreWeight: 5,
      rationale: 'Sesuai asas pelayanan publik yang objektif dan non-diskriminatif.',
    },
    {
      key: 'B',
      text: 'Mendahulukan kerabat dekat agar proses administrasi lebih cepat.',
      isCorrect: false,
      scoreWeight: 0,
      rationale: 'Bertentangan dengan integritas dan netralitas ASN.',
    },
  ],
};

describe('Proteksi Anti-Copy Soal, Jawaban & Pembahasan', () => {
  it('memblokir shortcut keyboard copy, cut, select-all, view-source, save, print, dan devtools', () => {
    const blockedEvents = [
      { key: 'c', ctrlKey: true },
      { key: 'C', metaKey: true },
      { key: 'x', ctrlKey: true },
      { key: 'X', metaKey: true },
      { key: 'a', ctrlKey: true },
      { key: 'A', metaKey: true },
      { key: 'u', ctrlKey: true },
      { key: 'p', ctrlKey: true },
      { key: 'p', metaKey: true },
      { key: 's', ctrlKey: true },
      { key: 's', metaKey: true },
      { key: 'Insert', ctrlKey: true },
      { key: 'F12' },
      { key: 'PrintScreen' },
      { key: 'I', ctrlKey: true, shiftKey: true },
      { key: 'J', ctrlKey: true, shiftKey: true },
      { key: 'K', ctrlKey: true, shiftKey: true },
      { key: 'i', metaKey: true, altKey: true },
      { key: 'j', metaKey: true, altKey: true },
    ];

    for (const evt of blockedEvents) {
      expect(isBlockedCopyShortcut(evt, null)).toBe(true);
    }
  });

  it('tetap mengizinkan shortcut navigasi ujian normal (A-E, R, panah kiri/kanan)', () => {
    const allowedExamKeys = [
      { key: 'a' },
      { key: 'B' },
      { key: 'c' },
      { key: 'd' },
      { key: 'e' },
      { key: 'r' },
      { key: 'R' },
      { key: 'ArrowLeft' },
      { key: 'ArrowRight' },
      { key: 'Enter' },
    ];

    for (const evt of allowedExamKeys) {
      expect(isBlockedCopyShortcut(evt, null)).toBe(false);
    }
  });

  it('tetap mengizinkan Ctrl/Cmd+C pada elemen input yang berada di luar area soal terproteksi', () => {
    const prevElement = globalThis.Element;
    const prevHtmlElement = globalThis.HTMLElement;
    const prevInput = globalThis.HTMLInputElement;
    const prevTextarea = globalThis.HTMLTextAreaElement;
    const prevSelect = globalThis.HTMLSelectElement;

    class MockElement {
      tagName: string;
      isContentEditable = false;
      protectedAncestor = false;
      constructor(tagName: string, protectedAncestor = false) {
        this.tagName = tagName;
        this.protectedAncestor = protectedAncestor;
      }
      closest(selector: string) {
        if (selector.includes('data-copy-protected') && this.protectedAncestor) {
          return this;
        }
        return null;
      }
    }
    class MockHTMLElement extends MockElement {}
    class MockHTMLInputElement extends MockHTMLElement {}
    class MockHTMLTextAreaElement extends MockHTMLElement {}
    class MockHTMLSelectElement extends MockHTMLElement {}

    Object.assign(globalThis, {
      Element: MockElement,
      HTMLElement: MockHTMLElement,
      HTMLInputElement: MockHTMLInputElement,
      HTMLTextAreaElement: MockHTMLTextAreaElement,
      HTMLSelectElement: MockHTMLSelectElement,
    });

    try {
      const outsideInput = new MockHTMLInputElement('INPUT', false);
      const insideProtectedInput = new MockHTMLInputElement('INPUT', true);
      const regularParagraph = new MockHTMLElement('P', true);

      expect(
        isBlockedCopyShortcut({ key: 'c', ctrlKey: true }, outsideInput as unknown as EventTarget)
      ).toBe(false);
      expect(
        isBlockedCopyShortcut({ key: 'c', ctrlKey: true }, insideProtectedInput as unknown as EventTarget)
      ).toBe(true);
      expect(
        isBlockedCopyShortcut({ key: 'c', metaKey: true }, regularParagraph as unknown as EventTarget)
      ).toBe(true);
    } finally {
      Object.assign(globalThis, {
        Element: prevElement,
        HTMLElement: prevHtmlElement,
        HTMLInputElement: prevInput,
        HTMLTextAreaElement: prevTextarea,
        HTMLSelectElement: prevSelect,
      });
    }
  });

  it('merender CopyProtectedContent dengan atribut data-copy-protected, class protected-exam-surface, dan badge opsional', () => {
    expect(COPY_PROTECTION_MESSAGE.length).toBeGreaterThan(10);

    const withBadgeHtml = renderToStaticMarkup(
      createElement(CopyProtectedContent, {
        showNoticeBadge: true,
        label: 'Soal Terproteksi',
        children: createElement('p', null, 'Isi naskah soal uji coba.'),
      })
    );
    expect(withBadgeHtml).toContain('data-copy-protected="true"');
    expect(withBadgeHtml).toContain('protected-exam-surface');
    expect(withBadgeHtml).toContain('aria-label="Soal Terproteksi"');
    expect(withBadgeHtml).toContain('Konten Soal &amp; Pembahasan Terlindungi (Anti-Copy)');
    expect(withBadgeHtml).toContain('Isi naskah soal uji coba.');

    const plainHtml = renderToStaticMarkup(
      createElement(CopyProtectedContent, {
        children: createElement('p', null, 'Pembahasan terlindungi.'),
      })
    );
    expect(plainHtml).toContain('data-copy-protected="true"');
    expect(plainHtml).toContain('protected-exam-surface');
    expect(plainHtml).not.toContain('Anti-Copy');
  });

  it('menonaktifkan drag gambar pada QuestionStimulus dan membungkus AnswerReviewCard dalam area anti-copy', () => {
    const stimulusHtml = renderToStaticMarkup(
      createElement(QuestionStimulus, {
        questionText: 'Perhatikan pola figural berikut.',
        imageUrl: '/assets/figural-sample.svg',
        altText: 'Diagram Soal',
      })
    );
    expect(stimulusHtml).toContain('draggable="false"');

    const reviewHtml = renderToStaticMarkup(
      createElement(MemoryRouter, {
        children: createElement(AnswerReviewCard, { item: SAMPLE_REVIEW_ITEM }),
      })
    );
    expect(reviewHtml).toContain('data-copy-protected="true"');
    expect(reviewHtml).toContain('protected-exam-surface');
    expect(reviewHtml).toContain('draggable="false"');
    expect(reviewHtml).toContain('Pembahasan');
  });

  it('memastikan seluruh halaman soal, jawaban, pembahasan, dan CSS memakai proteksi anti-copy', () => {
    const root = process.cwd();
    const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8');
    expect(css).toContain('.protected-exam-surface');
    expect(css).toContain('user-select: none');
    expect(css).toContain('-webkit-touch-callout: none');
    expect(css).toContain('@media print');

    for (const relPath of [
      'src/app/pages/TryoutPage.tsx',
      'src/app/pages/TryoutPembahasanPage.tsx',
      'src/app/pages/DrillingPage.tsx',
      'src/app/pages/MateriPage.tsx',
    ]) {
      const source = fs.readFileSync(path.join(root, relPath), 'utf8');
      expect(source).toContain('CopyProtectedContent');
      expect(source).toContain('useCopyProtectionGuard');
    }

    const answerCardSrc = fs.readFileSync(
      path.join(root, 'src/app/components/AnswerReviewCard.tsx'),
      'utf8'
    );
    expect(answerCardSrc).toContain('CopyProtectedContent');

    const stimulusSrc = fs.readFileSync(
      path.join(root, 'src/app/components/QuestionStimulus.tsx'),
      'utf8'
    );
    expect(stimulusSrc).toContain('draggable={false}');
  });
});
