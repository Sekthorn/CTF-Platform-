import { jsonFile, puzzleBytes, shuffle, type PuzzleDefinition } from './crypto-puzzle-utils';
import type { PracticeCase } from './web-practice-cases';

export const WEB_PRACTICE_PATH = '/labs/web';
export const practiceInstructions = 'Open your instance and download the four audit records. Compare each record with both requirements, then enter the requested record IDs at the checkpoint.';

export function practiceArchive(slug: string, exercise: PracticeCase): PuzzleDefinition {
  const [first, second] = exercise.checks;
  return {
    archiveNote: `Requirement 1: ${first[0]} Requirement 2: ${second[0]}`,
    suggestedTools: ['Text editor'],
    checkpoint: 'Enter two record IDs separated by a comma: first the record that meets both requirements, then the record that meets only requirement 1.',
    solution: 'Compare the observations with each requirement independently.',
    build(input) {
      const entropy = puzzleBytes(input, 'web-practice:' + slug, 16);
      const combinations = shuffle([[true, true], [true, false], [false, true], [false, false]], entropy);
      const prefix = entropy.subarray(12).toString('hex');
      const records = combinations.map(([meetsFirst, meetsSecond], index) => ({
        id: `${prefix}-${index + 1}`,
        observations: {
          [first[1]]: meetsFirst ? first[2] : first[3],
          [second[1]]: meetsSecond ? second[2] : second[3],
        },
      }));
      const both = combinations.findIndex(([a, b]) => a && b);
      const firstOnly = combinations.findIndex(([a, b]) => a && !b);
      return {
        files: { 'audit-records.json': jsonFile({
          scenario: exercise.scenario, requirements: [first[0], second[0]], records,
        }) },
        answer: `${records[both].id},${records[firstOnly].id}`,
      };
    },
  };
}
