import { FORKS } from './path.mjs';

// Keep each prompt, illustration and answer key together when drawing a quiz.
export const QUESTIONS = [
  {
    question: 'What is the maximum STAR Points reward in these Friends missions?',
    answers: ['300 STAR Points', '500 STAR Points', '750 STAR Points'],
    correct: 1,
    art: 'friends'
  },
  {
    question: 'How many STAR Points do you earn for completing 10 GMs?',
    answers: ['5 STAR Points', '20 STAR Points', '10 STAR Points'],
    correct: 2,
    art: 'gm'
  },
  {
    // https://startale.com/en/news/startale-app
    question: 'When was Startale App first officially announced?',
    answers: ['November 11, 2025', 'December 15, 2025', 'April 9, 2026'],
    correct: 0
  },
  {
    question: 'Which asset does this symbol represent?',
    answers: ['USDC', 'USDT', 'USDSC'],
    correct: 2,
    art: 'usdsc'
  },
  {
    question: 'Which asset does this symbol represent?',
    answers: ['sIPUSD', 'ipUSD', 'USDSC'],
    correct: 1,
    art: 'ipusd'
  },
  {
    question: 'Which asset does this symbol represent?',
    answers: ['ASTR', 'ASTER', 'STRK'],
    correct: 0,
    art: 'astr'
  },
  {
    // https://startale.com/en/news/ip-vault-round-2
    question: 'What is the maximum reward for “Deposit ipUSD into IP Vault”?',
    answers: ['5,000 STAR Points', '8,000 STAR Points', '6,000 STAR Points'],
    correct: 2,
    art: 'ip-vault'
  },
  {
    question: 'Who is this community member?',
    answers: ['Jerad', 'RAMZ', 'Puppet'],
    correct: 1,
    art: 'ramz'
  },
  {
    question: 'Who is this community member?',
    answers: ['Jerad', 'GX', 'RAMZ'],
    correct: 0,
    art: 'jerad'
  },
  {
    question: 'Who is this community member?',
    answers: ['RAMZ', 'Jerad', 'Puppet'],
    correct: 2,
    art: 'puppet'
  },
  {
    question: 'Who is this community member?',
    answers: ['Puppet', 'GX', 'Jerad'],
    correct: 1,
    art: 'gx'
  },
  {
    question: 'How many Mini Apps are listed in Startale App?',
    answers: ['More than 40', '18', '32'],
    correct: 0,
    art: 'mini-apps'
  }
];

export const CHECKPOINTS = [
  { at: FORKS[0].at + 112, forkIndex: 0 },
  { at: 1061.4, forkIndex: 2 }
];
export const ENDLESS_CHECKPOINT_START = 1761.4;
export const ENDLESS_CHECKPOINT_SPACING = 700;
export const GATE_OFFSET = 7;

export function checkpointDistance(index) {
  return index < CHECKPOINTS.length ? CHECKPOINTS[index].at
    : ENDLESS_CHECKPOINT_START + (index - CHECKPOINTS.length) * ENDLESS_CHECKPOINT_SPACING;
}

export function createQuestionDeck(random = Math.random) {
  let remaining = [], last, opening, first = true;
  return {
    newRun() {
      remaining = [];
      first = true;
    },
    draw() {
      if (!remaining.length) remaining = QUESTIONS.slice();
      // Separate portraits and asset quizzes with other prompts. If a prompt
      // fills more than half of the remaining slots, it has to go next.
      const counts = new Map();
      for (const { question } of remaining) counts.set(question, (counts.get(question) || 0) + 1);
      const candidates = remaining.filter(item =>
        item.question !== last?.question && (!first || item !== opening));
      const priority = candidates.filter(item => counts.get(item.question) > remaining.length / 2);
      const pool = priority.length ? priority : candidates.length ? candidates : remaining;
      const item = pool[Math.floor(random() * pool.length)];
      remaining.splice(remaining.indexOf(item), 1);
      if (first) opening = item;
      first = false;
      last = item;
      return item;
    }
  };
}

export function dueQuestion(distance, clearedCount) {
  return distance >= checkpointDistance(clearedCount) ? clearedCount : -1;
}

export function isCheckpointApproach(distance) {
  const near = at => distance >= at - 20 && distance < at + 32;
  if (CHECKPOINTS.some(checkpoint => near(checkpoint.at))) return true;
  const nearest = Math.max(0, Math.round((distance - ENDLESS_CHECKPOINT_START) / ENDLESS_CHECKPOINT_SPACING));
  return near(checkpointDistance(CHECKPOINTS.length + nearest));
}
