import { ChallengeDefinition, GameModeId } from '../types/game';

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'free-roam',
    name: 'Free Roam Cruise',
    arabicName: 'جولة حرة',
    description:
      'Drive endlessly across Egyptian highways. Earn EGP from distance covered, high-speed cruising above 120 km/h, and near-miss overtakes.',
    targetValue: 0,
    timeLimitSec: 0,
    rewardEgp: 0,
    unitLabel: 'km',
  },
  {
    id: 'near-miss-rush',
    name: 'Near-Miss Rush',
    arabicName: 'تحدي التجاوز السريع',
    description:
      'Thread through highway traffic and execute 10 close overtakes above 100 km/h before the 90-second timer expires.',
    targetValue: 10,
    timeLimitSec: 90,
    rewardEgp: 12000,
    unitLabel: 'overtakes',
  },
  {
    id: 'speed-trap-sprint',
    name: 'Speed Trap Sprint',
    arabicName: 'سباق الرادارات',
    description:
      'Blast through 5 highway radar speed traps at 150+ km/h within 110 seconds for a major cash payout.',
    targetValue: 5,
    timeLimitSec: 110,
    rewardEgp: 16000,
    unitLabel: 'radars',
  },
];

export function getChallengeById(id: GameModeId): ChallengeDefinition {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}
