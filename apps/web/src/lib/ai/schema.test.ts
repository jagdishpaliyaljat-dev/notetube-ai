import { describe, expect, it } from 'vitest'
import { normalizeGeneratedNotes, normalizeMcqs, assertNotes } from './schema'
import type { NotesLang, NotesStyle } from '@/lib/types'

const base = {
  videoId: 'abc123',
  title: 'Demo lecture',
  channel: 'Teacher',
  durationSec: 600,
  language: 'hinglish' as NotesLang,
  style: 'detailed' as NotesStyle,
  mcqCount: 10
}

describe('normalizeMcqs', () => {
  it('keeps only valid 4-option questions with an in-range answer', () => {
    const mcqs = normalizeMcqs(
      {
        mcqs: [
          {
            question: 'What is photosynthesis?',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 2,
            explanation: 'Plants make food using sunlight and chlorophyll.',
            timestamp: 30
          },
          {
            question: 'Five options should be dropped?',
            options: ['A', 'B', 'C', 'D', 'E'],
            correctIndex: 0,
            explanation: 'This item is invalid.',
            timestamp: 10
          },
          {
            question: 'Out of range answer should be dropped?',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 4,
            explanation: 'This item is invalid too.',
            timestamp: 10
          },
          {
            question: 'Duplicate options should be dropped?',
            options: ['A', 'A', 'C', 'D'],
            correctIndex: 0,
            explanation: 'This item is invalid as well.',
            timestamp: 10
          }
        ]
      },
      { count: 10, durationSec: 600 }
    )

    expect(mcqs).toHaveLength(1)
    expect(mcqs[0].correctIndex).toBe(2)
    expect(mcqs[0].difficulty).toBeUndefined()
  })

  it('clamps timestamps to the video duration', () => {
    const [mcq] = normalizeMcqs(
      {
        mcqs: [
          {
            question: 'Where is the topic taught?',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 0,
            explanation: 'Because the video says so in this part.',
            timestamp: 99_999
          }
        ]
      },
      { count: 1, durationSec: 600 }
    )
    expect(mcq.timestamp).toBe(600)
  })

  it('supports auto mode and custom limits above 30', () => {
    const raw = {
      mcqs: Array.from({ length: 45 }, (_, i) => ({
        question: `Sample exam question number ${i + 1} from video?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctIndex: i % 4,
        explanation: 'This is a clear two-line explanation grounded in the lecture.',
        timestamp: i * 10
      }))
    }
    expect(normalizeMcqs(raw, { count: 'auto', durationSec: 1200 })).toHaveLength(45)
    expect(normalizeMcqs(raw, { count: 40, durationSec: 1200 })).toHaveLength(40)
  })
})

describe('normalizeGeneratedNotes', () => {
  it('normalizes sections, Q&A, summary and MCQs into the notes contract', () => {
    const notes = normalizeGeneratedNotes(
      {
        title: 'Photosynthesis',
        channel: 'CrashCourse',
        durationSec: 600,
        overview: 'A complete overview of photosynthesis for exam revision.',
        sections: [
          {
            heading: 'Light reaction',
            startTime: 120,
            points: ['Chlorophyll absorbs light energy.'],
            questions: [
              { question: 'Where does the light reaction happen?', answer: 'In the thylakoid membrane.' }
            ],
            definitions: [{ term: 'Chlorophyll', meaning: 'Green pigment that absorbs light.' }],
            formulas: [{ name: 'Balanced equation', formula: '6CO2 + 6H2O -> C6H12O6 + 6O2' }],
            yaadRakho: ['Light reaction happens in the thylakoid.'],
            examTip: 'Remember the site of the light reaction.'
          },
          {
            heading: 'Calvin cycle',
            startTime: 20,
            points: ['The Calvin cycle fixes carbon dioxide.'],
            questions: [{ question: 'Too short', answer: 'x' }]
          }
        ],
        summary: ['Chlorophyll absorbs light.', 'The Calvin cycle fixes carbon dioxide.'],
        mcqs: [
          {
            question: 'Where does the light reaction happen?',
            options: ['Stroma', 'Thylakoid membrane', 'Cytoplasm', 'Nucleus'],
            correctIndex: 1,
            explanation: 'The thylakoid membrane holds the photosystems that absorb light.',
            timestamp: 120,
            difficulty: 'easy'
          }
        ]
      },
      base
    )

    expect(notes.videoId).toBe('abc123')
    expect(notes.language).toBe('hinglish')
    expect(notes.sections.map((s) => s.heading)).toEqual(['Calvin cycle', 'Light reaction'])
    expect(notes.sections[1].questions?.[0].answer).toContain('thylakoid')
    expect(notes.sections[0].questions).toBeUndefined()
    expect(notes.summary.length).toBeGreaterThanOrEqual(2)
    expect(notes.mcqs).toHaveLength(1)
    expect(notes.mcqs[0].difficulty).toBe('easy')
    expect(notes.transcriptSource).toBe('gemini')
    expect(() => assertNotes(notes)).not.toThrow()
  })

  it('rejects output without usable sections or MCQs', () => {
    const notes = normalizeGeneratedNotes(
      {
        overview: 'This overview is long enough to pass the length check.',
        sections: [],
        summary: ['One line'],
        mcqs: []
      },
      base
    )
    expect(() => assertNotes(notes)).toThrow()
  })
})
