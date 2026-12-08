import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureRapierInit, PhysicsWorld } from './PhysicsWorld';
import { VehiclePhysics } from './VehiclePhysics';
import { VEHICLES } from '../data/vehicles';
import { HIGHWAYS } from '../data/highways';
import { stepFuelAndTemp, stepNitroState } from '../gameplay/rules';

function runDriveSim(
  vehicleId: string,
  durationSec: number,
  dt: number,
  useFuelSystem: boolean,
  withStormAndWeave = false,
) {
  const spec = VEHICLES.find((v) => v.id === vehicleId) ?? VEHICLES[0];
  const hw = HIGHWAYS[0];
  const carriagewayW = hw.lanesPerDirection * hw.laneWidth;
  const roadHalfWidth = hw.medianWidth * 0.5 + carriagewayW;

  const physics = new PhysicsWorld(roadHalfWidth, hw.medianWidth * 0.5);
  const spawnX = -(hw.medianWidth * 0.5 + hw.laneWidth * 1.5);
  const vp = new VehiclePhysics(physics, spec, undefined, { x: spawnX, y: 0.62, z: 0 }, 0);

  let fuelLiters = spec.fuelCapacityL;
  let engineTempC = 88;
  const healthRatio = 1;
  let nitroRatio = 0.35;

  const steps = Math.round(durationSec / dt);
  let maxZ = 0;
  let minCruiseSpeedAfter10s = Infinity;
  let firstStopTime: number | null = null;
  let firstStopReason: string | null = null;
  let wheelLossCount = 0;

  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    const outOfFuel = useFuelSystem ? fuelLiters <= 0.05 : false;
    const firingNitro = withStormAndWeave && t % 30 >= 10 && t % 30 <= 12;
    const nitroOut = stepNitroState({
      nitroRatio,
      drafting: false,
      firing: firingNitro,
      speedKmh: Math.abs(vp.getDeltaSpeedMs() * 3.6),
      dt,
    });
    nitroRatio = nitroOut.nitroRatio;

    const cycleMod = t % 75;
    const sandstormWindX =
      withStormAndWeave && cycleMod >= 35 && cycleMod <= 57 ? Math.sin(t * 0.85) * 1.25 : 0;

    // Realistic lane-keeping steering with yaw damping
    const curPos = vp.chassisBody.translation();
    const yaw = vp.getYawRadians();
    const targetX = spawnX + (withStormAndWeave ? Math.sin(t * 0.25) * 2.5 : 0);
    const steer = withStormAndWeave
      ? Math.max(-0.5, Math.min(0.5, (targetX - curPos.x) * 0.08 - yaw * 1.6))
      : 0;

    const vehOut = vp.update(
      dt,
      {
        throttle: 1,
        brake: 0,
        steer,
        handbrake: false,
        nitroActive: nitroOut.nitroActive && !outOfFuel,
        sandstormWindX,
      },
      outOfFuel,
    );

    const pos = vp.chassisBody.translation();
    physics.updateWorldBoundsCenter(pos.z);
    physics.step(dt);

    const afterPos = vp.chassisBody.translation();
    if (afterPos.z > maxZ) maxZ = afterPos.z;

    if (useFuelSystem) {
      const ft = stepFuelAndTemp({
        fuelLiters,
        fuelCapacityL: spec.fuelCapacityL,
        consumptionRatePer100Km: spec.fuelConsumptionRate,
        engineTempC,
        healthRatio,
        speedKmh: vehOut.speedKmh,
        throttle: 1,
        nitroActive: nitroOut.nitroActive && !outOfFuel,
        dt,
      });
      fuelLiters = ft.fuelLiters;
      engineTempC = ft.engineTempC;
    }

    let contacts = 0;
    for (let w = 0; w < 4; w++) {
      if (vp.controller.wheelIsInContact(w)) contacts++;
    }
    if (t > 1 && contacts < 4) {
      wheelLossCount++;
    }

    if (t >= 10) {
      if (vehOut.speedKmh < minCruiseSpeedAfter10s) {
        minCruiseSpeedAfter10s = vehOut.speedKmh;
      }
      if (vehOut.speedKmh < 20 && firstStopTime === null) {
        firstStopTime = Number(t.toFixed(2));
        firstStopReason = `speed=${vehOut.speedKmh.toFixed(1)} fuel=${fuelLiters.toFixed(2)} z=${afterPos.z.toFixed(1)} y=${afterPos.y.toFixed(2)} contacts=${contacts}`;
      }
    }
  }

  vp.dispose();
  physics.dispose();

  return {
    vehicleId,
    dt,
    useFuelSystem,
    withStormAndWeave,
    maxZ: Number(maxZ.toFixed(1)),
    finalFuel: Number(fuelLiters.toFixed(2)),
    minCruiseSpeedAfter10s: Number(minCruiseSpeedAfter10s.toFixed(1)),
    firstStopTime,
    firstStopReason,
    wheelLossCount,
  };
}

test('3+ minute (240s) endurance run across vehicles, sandstorms, nitro, and timesteps', async () => {
  await ensureRapierInit();

  const results = [
    runDriveSim('luxury-sedan', 240, 1 / 60, true, true),
    runDriveSim('toyota-corolla', 240, 1 / 60, true, true),
    runDriveSim('toyota-supra', 240, 1 / 60, true, true),
    runDriveSim('egypt-microbus', 240, 1 / 60, true, true),
    runDriveSim('luxury-sedan', 240, 0.05, true, true),
  ];

  console.log('ENDURANCE DIAGNOSTIC:', JSON.stringify(results, null, 2));

  for (const r of results) {
    assert.equal(
      r.firstStopTime,
      null,
      `Vehicle ${r.vehicleId} (dt=${r.dt}) stopped at t=${r.firstStopTime}s: ${r.firstStopReason}`,
    );
    assert.ok(
      r.minCruiseSpeedAfter10s > 110,
      `Vehicle ${r.vehicleId} dropped to ${r.minCruiseSpeedAfter10s} km/h`,
    );
    assert.ok(
      r.finalFuel > 5,
      `Vehicle ${r.vehicleId} ran low/out of fuel (${r.finalFuel}L) within 4 minutes`,
    );
  }
});
