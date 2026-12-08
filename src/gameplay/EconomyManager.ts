import { useGameStore } from '../store/useGameStore';
import { computeRepairCostEgp } from './rules';

export class EconomyManager {
  private distanceBufferKm = 0;

  /**
   * 5x rebalanced payouts for distance and high-speed cruising (>130 km/h),
   * multiplied further by wrong-way or Khamasin sandstorm bonuses.
   */
  public recordDistance(
    deltaKm: number,
    speedKmh: number,
    bonusMultiplier = 1,
  ): void {
    if (deltaKm <= 0) return;
    this.distanceBufferKm += deltaKm;
    if (this.distanceBufferKm >= 0.25) {
      const steps = Math.floor(this.distanceBufferKm / 0.25);
      this.distanceBufferKm -= steps * 0.25;
      const basePayout = speedKmh > 130 ? 550 : 325;
      useGameStore
        .getState()
        .addCash(Math.round(steps * basePayout * bonusMultiplier));
    }
  }

  public payToll(feeEgp: number): void {
    const store = useGameStore.getState();
    const paid = store.spendCash(feeEgp);
    store.pushToast({
      title: 'Toll Plaza · الكارتة',
      subtitle: paid ? 'Electronic pass cleared' : 'Emergency pass granted',
      amountEgp: paid ? -feeEgp : 0,
      tone: 'info',
    });
    store.applyContractProgress('tolls', 1);
  }

  public performRepair(
    healthRatio: number,
    engineTempC: number,
  ): { repaired: boolean; cost: number } {
    const store = useGameStore.getState();
    const cost = computeRepairCostEgp(healthRatio, engineTempC);
    if (cost === 0) {
      store.pushToast({
        title: 'Vehicle Healthy',
        subtitle: 'Bodywork and engine temperature are optimal',
        tone: 'info',
      });
      return { repaired: false, cost: 0 };
    }

    const paid = store.spendCash(cost);
    if (paid) {
      store.pushToast({
        title: 'Roadside Repair Complete',
        subtitle: 'Chassis restored & radiator cooled',
        amountEgp: -cost,
        tone: 'reward',
      });
      return { repaired: true, cost };
    }

    store.pushToast({
      title: 'Emergency Roadside Repair',
      subtitle: 'Complimentary highway assistance applied',
      tone: 'info',
    });
    return { repaired: true, cost: 0 };
  }

  public refuelStep(
    currentLiters: number,
    capacityL: number,
    dt: number,
  ): number {
    if (currentLiters >= capacityL - 0.05) return capacityL;
    const fillRateLPerSec = 18;
    const added = Math.min(capacityL - currentLiters, fillRateLPerSec * dt);
    const cost = Math.round(added * 15.25);
    const store = useGameStore.getState();
    if (cost > 0 && store.cashEgp >= cost) {
      store.spendCash(cost);
    }
    return currentLiters + added;
  }

  public reset(): void {
    this.distanceBufferKm = 0;
  }
}
