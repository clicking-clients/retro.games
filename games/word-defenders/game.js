import { defenders } from '../../assets/defenders.js';
import { pick } from '../../assets/portal.js';

const LISTS = {
  b0: ['an', 'as', 'at', 'in', 'is', 'it', 'on', 'up', 'go', 'to'],
  b1: ['ant', 'nap', 'nip', 'pan', 'pat', 'pin', 'pit', 'sat', 'sip', 'sit', 'tan', 'tap', 'tin', 'tip', 'cat', 'dog', 'sun', 'hat'],
  easy: ['fish', 'frog', 'tree', 'milk', 'bird', 'cake', 'star', 'ship', 'jump', 'blue', 'rain', 'duck'],
  medium: ['apple', 'chair', 'train', 'horse', 'glass', 'beach', 'cloud', 'plant', 'smile', 'tiger', 'water'],
  hard: ['banana', 'school', 'friend', 'planet', 'happy', 'garden', 'rocket', 'monkey', 'pencil', 'winter'],
  expert: ['elephant', 'computer', 'kangaroo', 'mountain', 'diamond', 'dinosaur', 'treasure', 'butterfly', 'adventure'],
};

defenders({
  id: 'word-defenders', title: 'Word Defenders', accent: '#3de1ff', mode: 'word',
  intro: 'Words are falling! Start typing a word and your cannon locks on — finish spelling it to blast it. Clear the level to launch the rocket.',
  help: 'Type the falling words · Backspace to switch word · Esc to pause',
  settings: [
    { key: 'list', label: 'Word list', type: 'select', value: 'b1', options: [['b0', 'Beginner — 2 letters'], ['b1', 'Beginner — 3 letters'], ['easy', 'Easy — 4 letters'], ['medium', 'Medium — 5 letters'], ['hard', 'Hard — 6 letters'], ['expert', 'Expert — long words']] },
    { key: 'custom', label: 'Or your own words (comma separated)', type: 'text', value: '', placeholder: 'e.g. mum, dad, footy, beach' },
  ],
  make(s) {
    const custom = (s.custom || '').split(/[\s,]+/).map(w => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
    const w = pick(custom.length ? custom : LISTS[s.list] || LISTS.b1);
    return { label: w.toUpperCase(), answer: w };
  },
});
