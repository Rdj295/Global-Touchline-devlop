import type { TeamInstructions, WorldManagerTacticalStyle } from '../types/game';

/**
 * Lightweight pure helpers extracted from `globalNameBanks.ts` so engines
 * that only need string normalization or tactical style defaults do not
 * depend on the full 94.5 KB global name pool module.
 *
 * All exports are re-exported from `globalNameBanks.ts` for full backward compatibility.
 */

export function normalizeGlobalNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function buildManagerTacticalInstructions(
  style: WorldManagerTacticalStyle,
  attackingTendency = 65,
  pressingIntensity = 65,
): Partial<TeamInstructions> {
  const highPress = pressingIntensity >= 78;
  const lowPress = pressingIntensity <= 48;
  const veryAttacking = attackingTendency >= 82;

  switch (style) {
    case 'Gegenpress':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Much Higher',
        directness: 'Standard',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: false,
        counterPress: true,
        regroup: false,
        counterAttack: true,
        defensiveLine: 'High',
        lineOfEngagement: 'High',
        pressing: highPress ? 'Urgent' : 'High',
        defensiveCompactness: 'Compact',
        preventShortGk: true,
        offsideTrap: true,
        transitionBehavior: 'CounterPressHold',
        possessionRetention: 'Balanced',
      };
    case 'Tiki-Taka':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Lower',
        directness: 'Shorter',
        width: 'Narrow',
        playOutFromBack: true,
        workBallIntoBox: true,
        counterPress: true,
        regroup: false,
        counterAttack: false,
        defensiveLine: 'High',
        lineOfEngagement: 'High',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: true,
        offsideTrap: true,
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'High',
      };
    case 'Vertical Possession':
      return {
        mentality: 'Positive',
        tempo: 'Higher',
        directness: 'Shorter',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: true,
        counterPress: true,
        regroup: false,
        counterAttack: true,
        defensiveLine: 'High',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Standard',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'High',
      };
    case 'Wing Play':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Wide',
        attackFocus: 'BothFlanks',
        crossingStyle: 'Whipped',
        overlapFlanks: true,
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: pressingIntensity >= 68,
        regroup: pressingIntensity < 68,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Standard',
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Balanced',
      };
    case 'Low-Block Counter':
      return {
        mentality: 'Defensive',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Narrow',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Low',
        lineOfEngagement: 'Low',
        pressing: lowPress ? 'Low' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Low',
      };
    case 'Catenaccio':
      return {
        mentality: attackingTendency <= 45 ? 'Very Defensive' : 'Defensive',
        tempo: 'Lower',
        directness: 'More Direct',
        width: 'Narrow',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Low',
        lineOfEngagement: 'Low',
        pressing: 'Low',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        getStuckIn: true,
        transitionBehavior: 'ImmediateRegroup',
        possessionRetention: 'Low',
      };
    case 'Direct Counter':
      return {
        mentality: attackingTendency >= 72 ? 'Positive' : 'Balanced',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Balanced',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Low',
        pressing: pressingIntensity >= 72 ? 'High' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Low',
      };
    case 'Balanced':
    default:
      return {
        mentality: attackingTendency >= 75 ? 'Positive' : 'Balanced',
        tempo: 'Standard',
        directness: 'Standard',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: false,
        counterPress: pressingIntensity >= 70,
        regroup: pressingIntensity < 70,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : lowPress ? 'Low' : 'Standard',
        defensiveCompactness: 'Standard',
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'Balanced',
      };
  }
}
