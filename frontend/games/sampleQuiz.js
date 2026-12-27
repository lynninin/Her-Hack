export const sampleQuiz = {
  quizId: 'local-sample', subject: 'Sample practice', concepts: [
    { id: 'linked-list-insertion', title: 'Linked list insertion', summary: 'Updating next pointers when inserting a node.' },
    { id: 'balanced-forces', title: 'Balanced forces', summary: 'Zero net force means zero acceleration.' },
    { id: 'historical-timeline', title: 'Historical timeline', summary: 'Arrange events in chronological order.' }
  ],
  questions: [
    { id: 'sample-1', conceptId: 'linked-list-insertion', prompt: 'To insert X between A and B in a singly linked list, which links are needed?', options: ['A → X, X → B', 'A → B, B → X', 'X → A, A → B', 'B → A, A → X'], correctIndex: 0 },
    { id: 'sample-2', conceptId: 'balanced-forces', prompt: 'A box has 10 N acting left and 10 N acting right. What is the net force?', options: ['20 N right', '0 N', '10 N left', '10 N right'], correctIndex: 1 },
    { id: 'sample-3', conceptId: 'historical-timeline', prompt: 'Which order is chronological?', options: ['2020, 1990, 2010', '2010, 2020, 1990', '1990, 2010, 2020', '2020, 2010, 1990'], correctIndex: 2 }
  ]
};
