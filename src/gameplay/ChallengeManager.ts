import { ChallengeState, GameModeId } from '../types/game';
import { getChallengeById } from '../data/challenges';
import { useGameStore } from '../store/useGameStore';
import {
  advanceChallengeTimer,
  computeNearMissReward,
  createInitialChallengeState,
} from './rules';

export class ChallengeManager {
  private state: ChallengeState;
  private comboWindowSec = 0;

  constructor(modeId: GameModeId) {
    this.state = createInitialChallengeState(modeId);
  }

  public reset(modeId: GameModeId): void {
    this.state = createInitialChallengeState(modeId);
    this.comboWindowSec = 0;
    useGameStore.getState().setChallengeState(this.state);
  }

  public getState(): ChallengeState {
    return this.state;
  }

  public update(dt: number): void {
    if (!this.state.active || this.state.completed || this.state.failed) return;

    if (this.comboWindowSec > 0) {
      this.comboWindowSec = Math.max(0, this.comboWindowSec - dt);
      if (this.comboWindowSec === 0 && this.state.nearMissCombo > 0) {
        this.state = { ...this.state, nearMissCombo: 0 };
        useGameStore.getState().setChallengeState(this.state);
      }
    }

    const next = advanceChallengeTimer(this.state, dt);
    if (next !== this.state) {
      this.state = next;
      useGameStore.getState().setChallengeState(this.state);
      if (next.failed) {
        useGameStore.getState().setGameState('gameover');
      }
    }
  }

  public onNearMiss(
    speedKmh: number,
    bonusMultiplier = 1,
  ): { rewardEgp: number; combo: number } {
    const nextCombo = Math.min(10, this.state.nearMissCombo + 1);
    const reward = Math.round(
      computeNearMissReward(speedKmh, nextCombo) * bonusMultiplier,
    );
    this.comboWindowSec = 4.5;

    const store = useGameStore.getState();
    if (reward > 0) {
      store.addCash(reward);
      store.applyContractProgress('near_miss', 1);
    }

    let progress = this.state.progress;
    let completed = this.state.completed;
    let active = this.state.active;
    let rewardEarnedEgp = this.state.rewardEarnedEgp + reward;

    if (this.state.modeId === 'near-miss-rush' && speedKmh >= 100 && active) {
      progress += 1;
      if (progress >= this.state.target) {
        const def = getChallengeById('near-miss-rush');
        completed = true;
        active = false;
        rewardEarnedEgp += def.rewardEgp;
        store.addCash(def.rewardEgp);
        store.recordBestScore(
          `near-miss-rush_${store.selectedHighwayId}`,
          Math.round(this.state.timeRemainingSec),
        );
      }
    }

    this.state = {
      ...this.state,
      nearMissCombo: nextCombo,
      maxCombo: Math.max(this.state.maxCombo, nextCombo),
      progress,
      completed,
      active,
      rewardEarnedEgp,
      endReason: completed ? 'All 10 high-speed overtakes completed!' : undefined,
    };
    store.setChallengeState(this.state);

    if (reward > 0) {
      store.pushToast({
        title: `تعدية على الشعرة · ×${nextCombo}`,
        subtitle: `${Math.round(speedKmh)} km/h close weave`,
        amountEgp: reward,
        tone: 'reward',
      });
    }

    if (completed) {
      store.setGameState('gameover');
    }

    return { rewardEgp: reward, combo: nextCombo };
  }

  public onSpeedTrapTriggered(speedKmh: number, targetSpeedKmh: number): boolean {
    const passed = speedKmh >= targetSpeedKmh;
    const store = useGameStore.getState();
    const bonus = passed ? 1600 + Math.round((speedKmh - targetSpeedKmh) * 28) : 0;

    if (!passed) {
      store.pushToast({
        title: `Radar Clocked ${Math.round(speedKmh)} km/h`,
        subtitle:
          speedKmh >= 120
            ? 'Speed camera flashed!'
            : `Clear ${targetSpeedKmh}+ km/h for sprint bonus`,
        tone: 'warning',
      });
      return false;
    }

    store.addCash(bonus);
    let progress = this.state.progress;
    let completed = this.state.completed;
    let active = this.state.active;
    let rewardEarnedEgp = this.state.rewardEarnedEgp + bonus;

    if (this.state.modeId === 'speed-trap-sprint' && active) {
      progress += 1;
      if (progress >= this.state.target) {
        const def = getChallengeById('speed-trap-sprint');
        completed = true;
        active = false;
        rewardEarnedEgp += def.rewardEgp;
        store.addCash(def.rewardEgp);
        store.recordBestScore(
          `speed-trap-sprint_${store.selectedHighwayId}`,
          Math.round(this.state.timeRemainingSec),
        );
      }
    }

    this.state = {
      ...this.state,
      speedTrapHits: this.state.speedTrapHits + 1,
      progress,
      completed,
      active,
      rewardEarnedEgp,
      endReason: completed ? 'All 5 highway radar traps cleared!' : undefined,
    };
    store.setChallengeState(this.state);

    store.pushToast({
      title: `رادار · ${Math.round(speedKmh)} km/h!`,
      subtitle: 'High-speed radar trap cleared',
      amountEgp: bonus,
      tone: 'reward',
    });

    if (completed) {
      store.setGameState('gameover');
    }

    return true;
  }

  public onVehicleWrecked(): void {
    if (!this.state.active) return;
    this.state = {
      ...this.state,
      active: false,
      failed: true,
      endReason: 'Vehicle chassis suffered critical collision damage.',
    };
    useGameStore.getState().setChallengeState(this.state);
    useGameStore.getState().setGameState('gameover');
  }
}
