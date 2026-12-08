import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceChallengeTimer,
  advanceContracts,
  computeEffectiveVehicleStats,
  computeGearAndRpm,
  computeNearMissReward,
  computeRepairCostEgp,
  createInitialChallengeState,
  createInitialContracts,
  getUpgradeCostEgp,
  stepFuelAndTemp,
  stepNitroState,
} from './rules';
import { getVehicleById } from '../data/vehicles';

test('computeEffectiveVehicleStats scales speed, engine force, and turbo with upgrades', () => {
  const corolla = getVehicleById('toyota-corolla');
  const base = computeEffectiveVehicleStats(corolla);
  assert.equal(base.maxSpeedKmh, corolla.maxSpeedKmh);
  assert.equal(base.hasTurbo, false);

  const tuned = computeEffectiveVehicleStats(corolla, {
    engine: 2,
    brakes: 1,
    handling: 1,
    turbo: 1,
  });
  assert.ok(tuned.maxSpeedKmh > base.maxSpeedKmh);
  assert.ok(tuned.engineForce > base.engineForce);
  assert.ok(tuned.brakeForce > base.brakeForce);
  assert.equal(tuned.hasTurbo, true);
});

test('getUpgradeCostEgp provides affordable Tier-1 (500-1500 EGP) escalating costs and 0 at max', () => {
  const tier0 = getUpgradeCostEgp('engine', 0);
  const tier1 = getUpgradeCostEgp('engine', 1);
  const tier2 = getUpgradeCostEgp('engine', 2);
  const maxed = getUpgradeCostEgp('engine', 3);
  assert.ok(tier0 >= 500 && tier0 <= 1500);
  assert.ok(tier1 > tier0 && tier2 > tier1);
  assert.equal(maxed, 0);
});

test('computeRepairCostEgp scales with damage and overheating', () => {
  assert.equal(computeRepairCostEgp(1.0, 90), 0);
  const light = computeRepairCostEgp(0.8, 92);
  const heavy = computeRepairCostEgp(0.3, 118);
  assert.ok(light >= 150);
  assert.ok(heavy > light);
});

test('computeGearAndRpm shifts upward as speed rises and handles reverse', () => {
  const idle = computeGearAndRpm(0, 220, 0, false);
  assert.equal(idle.gear, 1);
  assert.equal(idle.rpm, 850);

  const highway = computeGearAndRpm(180, 220, 0.9, false);
  assert.ok(highway.gear >= 5);
  assert.ok(highway.rpm > 3500);

  const rev = computeGearAndRpm(-15, 220, 0.5, true);
  assert.equal(rev.gear, -1);
  assert.ok(rev.rpm > 1000);
});

test('stepFuelAndTemp consumes visible fuel and elevates temperature when damaged', () => {
  const res = stepFuelAndTemp({
    fuelLiters: 50,
    fuelCapacityL: 60,
    consumptionRatePer100Km: 10,
    engineTempC: 90,
    healthRatio: 0.4,
    speedKmh: 190,
    throttle: 1,
    nitroActive: true,
    dt: 1.0,
  });
  assert.ok(res.fuelLiters < 49.9);
  assert.ok(res.engineTempC > 90);
});

test('stepNitroState charges while drafting and depletes while firing', () => {
  const charged = stepNitroState({
    nitroRatio: 0.2,
    drafting: true,
    firing: false,
    speedKmh: 140,
    dt: 1.0,
  });
  assert.ok(charged.nitroRatio > 0.4);
  assert.equal(charged.nitroActive, false);

  const fired = stepNitroState({
    nitroRatio: charged.nitroRatio,
    drafting: false,
    firing: true,
    speedKmh: 140,
    dt: 0.5,
  });
  assert.ok(fired.nitroRatio < charged.nitroRatio);
  assert.equal(fired.nitroActive, true);
});

test('computeNearMissReward requires 85+ km/h and scales with combo up to 10x', () => {
  assert.equal(computeNearMissReward(70, 1), 0);
  const r1 = computeNearMissReward(120, 1);
  const r5 = computeNearMissReward(120, 5);
  const r10 = computeNearMissReward(120, 10);
  assert.ok(r1 >= 900 && r5 > r1 && r10 > r5);
});

test('advanceContracts tracks progress, awards EGP on completion, and rotates replacement', () => {
  const initial = createInitialContracts();
  assert.equal(initial.length, 3);
  const res = advanceContracts(initial, 'tolls', 2);
  assert.equal(res.completedContracts.length, 1);
  assert.equal(res.totalRewardEgp, 1500);
  assert.equal(res.nextContracts.length, 3);
  assert.notEqual(res.nextContracts[2].id, initial[2].id);
});

test('challenge timer fails timed mode when timer reaches zero', () => {
  let state = createInitialChallengeState('near-miss-rush');
  state = advanceChallengeTimer(state, 95);
  assert.equal(state.failed, true);
  assert.equal(state.active, false);
  assert.equal(state.timeRemainingSec, 0);
});
