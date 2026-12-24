/**
 * @file protection-subsystem.test.ts
 * @description Unit tests for ProtectionSubsystem.evaluate (AZ-1, PZ-1, and 29 annunciator lamps).
 * Designed using equivalence partitioning, boundary value analysis, decision tables, and state transitions.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { ProtectionSubsystem } from '../protection/protection-subsystem.js';
import {
  AlarmsState,
  AnnunciatorLamps,
  ControlInputs,
  DerivedParameters,
  EquipmentState,
  InternalPhysicalState,
} from '../core/types.js';

function createNominalInternal(): InternalPhysicalState {
  return {
    n: 1.0,
    precursors: { c1: 1, c2: 1, c3: 1, c4: 1, c5: 1, c6: 1 },
    T_fuel: 1123.15,
    T_cool_core: 586.15,
    T_hot_leg: 601.75,
    T_sg_prim: 575.15,
    T_cold_leg: 571.35,
    P_prim: 16.20e6,
    M_pzr_water: 25000,
    T_pzr_water: 621.15,
    W_prim: 86000,
    M_sg_water: 160000,
    P_sec: 7.00e6,
    omega_turb: 314.159265,
    C_boron: 550,
    Q_decay: 200,
  };
}

function createNominalDerived(): DerivedParameters {
  return {
    Q_fiss: 3000,
    Q_thermal: 3200,
    powerPercent: 100,
    Q_fuel_to_coolant: 3200,
    Q_sg_total: 3200,
    D_steam_total: 1773.25,
    D_turb: 1773.25,
    D_bruK: 0,
    D_bruA: 0,
    N_turb_mech: 1200,
    P_electric: 1200,
    T_core_in_C: 298.2,
    T_core_out_C: 328.6,
    deltaT_core: 30.4,
    T_cool_avg_C: 313.4,
    T_fuel_C: 850.0,
    level_pzr_m: 8.45,
    level_sg_m: 2.40,
    P_prim_MPa: 16.20,
    P_sec_MPa: 7.00,
    reactivity_total_pcm: 0,
    reactivity_rods_pcm: 0,
    reactivity_doppler_pcm: 0,
    reactivity_coolant_pcm: 0,
    reactivity_boron_pcm: 0,
    reactivity_ext_pcm: 0,
    reactor_period_s: 9999,
    frequency_Hz: 50.0,
  };
}

function createNominalEquipment(): EquipmentState {
  return {
    rodPositionActual: 0.70,
    turbineValveActual: 1.0,
    turbineStopValvesOpen: true,
    rcpSpeedActual: 1.0,
    rcpStates: [true, true, true, true],
    rcpCountActive: 4,
    pzrSprayFlowActual: 0,
    pzrHeaterPowerActual: 0.18,
    pzrHeaterGroupsActive: 1,
    scramActive: false,
    bruKActual: 0,
    bruAActual: 0,
    gridBreakerClosed: true,
    boronPumpRunning: false,
    pureWaterPumpRunning: false,
  };
}

function createNominalInputs(): ControlInputs {
  return {
    rodPositionTarget: 0.70,
    rodControlMode: 'MANUAL',
    boronInjectionRate: 0,
    boronPumpActive: false,
    pureWaterPumpActive: false,
    turbineValveTarget: 1.0,
    turbineStopValvesOpen: true,
    feedwaterControlMode: 'AUTO',
    feedwaterFlowTarget: 1773.25,
    pzrControlMode: 'AUTO',
    pzrSprayValveTarget: 0,
    pzrHeaterPowerTarget: 0.18,
    rcpActive: [true, true, true, true],
    rcpSpeedTarget: 1.0,
    bruKTarget: -1,
    bruATarget: -1,
    gridConnected: true,
    manualScram: false,
  };
}

function createClearLamps(): AnnunciatorLamps {
  return {
    LAMP_AZ1: false,
    LAMP_AZ2: false,
    LAMP_PZ1: false,
    LAMP_CRIT_POWER: false,
    LAMP_CRIT_PERIOD: false,
    LAMP_P_PRIM_HIGH_TRIP: false,
    LAMP_P_PRIM_LOW_TRIP: false,
    LAMP_T_OUT_HIGH_TRIP: false,
    LAMP_SG_LEVEL_LOW_TRIP: false,
    LAMP_TURBINE_TRIPPED: false,
    LAMP_GRID_DISCONNECT: false,
    LAMP_POWER_WARN: false,
    LAMP_PERIOD_WARN: false,
    LAMP_P_PRIM_WARN: false,
    LAMP_P_SEC_WARN: false,
    LAMP_SG_LEVEL_HIGH: false,
    LAMP_RCP1_OFF: false,
    LAMP_RCP2_OFF: false,
    LAMP_RCP3_OFF: false,
    LAMP_RCP4_OFF: false,
    LAMP_BRU_K_OPEN: false,
    LAMP_BRU_A_OPEN: false,
    LAMP_PZR_HEATERS_FULL: false,
    LAMP_PZR_SPRAY_ON: false,
    LAMP_BORON_INJECTION: false,
    LAMP_PURE_WATER: false,
    LAMP_STEADY_STATE: false,
    LAMP_GRID_SYNC: false,
    LAMP_ROD_TOP: false,
    LAMP_ROD_BOTTOM: false,
    LAMP_AUTO_PRESSURE: false,
    LAMP_AUTO_LEVEL_SG: false,
  };
}

function createClearAlarms(): AlarmsState {
  return {
    az1Active: false,
    az2Active: false,
    pz1Active: false,
    highPowerWarning: false,
    highPowerTrip: false,
    shortPeriodWarning: false,
    shortPeriodTrip: false,
    highPrimaryPressureWarning: false,
    highPrimaryPressureTrip: false,
    lowPrimaryPressureTrip: false,
    highCoreOutTempTrip: false,
    lowSgLevelTrip: false,
    highSecondaryPressureWarning: false,
    lamps: createClearLamps(),
  };
}

function evalWithOverrides(overrides?: {
  internal?: Partial<InternalPhysicalState>;
  derived?: Partial<DerivedParameters>;
  equipment?: Partial<EquipmentState>;
  inputs?: Partial<ControlInputs>;
  isSteadyState?: boolean;
  previousAlarms?: Partial<AlarmsState>;
}): AlarmsState {
  return ProtectionSubsystem.evaluate(
    { ...createNominalInternal(), ...overrides?.internal },
    { ...createNominalDerived(), ...overrides?.derived },
    { ...createNominalEquipment(), ...overrides?.equipment },
    { ...createNominalInputs(), ...overrides?.inputs },
    overrides?.isSteadyState ?? true,
    { ...createClearAlarms(), ...overrides?.previousAlarms },
  );
}

test('Штатный номинал: защиты выключены, штатные статусные лампы горят', () => {
  const res = evalWithOverrides();
  assert.equal(res.az1Active, false);
  assert.equal(res.pz1Active, false);
  assert.equal(res.lamps.LAMP_AZ1, false);
  assert.equal(res.lamps.LAMP_PZ1, false);
  assert.equal(res.lamps.LAMP_STEADY_STATE, true);
  assert.equal(res.lamps.LAMP_GRID_SYNC, true);
  assert.equal(res.lamps.LAMP_AUTO_PRESSURE, true);
  assert.equal(res.lamps.LAMP_AUTO_LEVEL_SG, true);
});

test('Мощность: границы ПЗ-1 (3328.0 МВт) и АЗ-1 (3424.0 МВт)', () => {
  const atWarnBoundary = evalWithOverrides({ derived: { Q_thermal: 3328.0 } });
  assert.equal(atWarnBoundary.highPowerWarning, false);
  assert.equal(atWarnBoundary.pz1Active, false);

  const aboveWarn = evalWithOverrides({ derived: { Q_thermal: 3328.01 } });
  assert.equal(aboveWarn.highPowerWarning, true);
  assert.equal(aboveWarn.pz1Active, true);
  assert.equal(aboveWarn.highPowerTrip, false);
  assert.equal(aboveWarn.az1Active, false);
  assert.equal(aboveWarn.lamps.LAMP_POWER_WARN, true);

  const atTripBoundary = evalWithOverrides({ derived: { Q_thermal: 3424.0 } });
  assert.equal(atTripBoundary.highPowerTrip, false);
  assert.equal(atTripBoundary.az1Active, false);

  const aboveTrip = evalWithOverrides({ derived: { Q_thermal: 3424.01 } });
  assert.equal(aboveTrip.highPowerTrip, true);
  assert.equal(aboveTrip.az1Active, true);
  assert.equal(aboveTrip.lamps.LAMP_CRIT_POWER, true);
  assert.equal(aboveTrip.lamps.LAMP_AZ1, true);
});

test('Период реактора: неположительные значения, границы < 20 с и < 10 с', () => {
  const negativePeriod = evalWithOverrides({ derived: { reactor_period_s: -5.0 } });
  assert.equal(negativePeriod.shortPeriodWarning, false);
  assert.equal(negativePeriod.shortPeriodTrip, false);
  assert.equal(negativePeriod.az1Active, false);

  const zeroPeriod = evalWithOverrides({ derived: { reactor_period_s: 0.0 } });
  assert.equal(zeroPeriod.shortPeriodWarning, false);
  assert.equal(zeroPeriod.shortPeriodTrip, false);

  const atWarnBoundary = evalWithOverrides({ derived: { reactor_period_s: 20.0 } });
  assert.equal(atWarnBoundary.shortPeriodWarning, false);

  const belowWarn = evalWithOverrides({ derived: { reactor_period_s: 19.99 } });
  assert.equal(belowWarn.shortPeriodWarning, true);
  assert.equal(belowWarn.pz1Active, true);
  assert.equal(belowWarn.shortPeriodTrip, false);

  const atTripBoundary = evalWithOverrides({ derived: { reactor_period_s: 10.0 } });
  assert.equal(atTripBoundary.shortPeriodTrip, false);
  assert.equal(atTripBoundary.az1Active, false);

  const belowTrip = evalWithOverrides({ derived: { reactor_period_s: 9.99 } });
  assert.equal(belowTrip.shortPeriodTrip, true);
  assert.equal(belowTrip.az1Active, true);
  assert.equal(belowTrip.lamps.LAMP_CRIT_PERIOD, true);
});

test('Давление 1 контура: границы < 14.50 МПа, > 16.60 МПа и > 17.60 МПа', () => {
  const atLowBoundary = evalWithOverrides({ internal: { P_prim: 14.50e6 } });
  assert.equal(atLowBoundary.lowPrimaryPressureTrip, false);
  assert.equal(atLowBoundary.az1Active, false);

  const belowLow = evalWithOverrides({ internal: { P_prim: 14.49e6 } });
  assert.equal(belowLow.lowPrimaryPressureTrip, true);
  assert.equal(belowLow.az1Active, true);
  assert.equal(belowLow.lamps.LAMP_P_PRIM_LOW_TRIP, true);

  const atWarnBoundary = evalWithOverrides({ internal: { P_prim: 16.60e6 } });
  assert.equal(atWarnBoundary.highPrimaryPressureWarning, false);

  const aboveWarn = evalWithOverrides({ internal: { P_prim: 16.61e6 } });
  assert.equal(aboveWarn.highPrimaryPressureWarning, true);
  assert.equal(aboveWarn.pz1Active, true);
  assert.equal(aboveWarn.lamps.LAMP_P_PRIM_WARN, true);

  const atTripBoundary = evalWithOverrides({ internal: { P_prim: 17.60e6 } });
  assert.equal(atTripBoundary.highPrimaryPressureTrip, false);
  assert.equal(atTripBoundary.az1Active, false);

  const aboveTrip = evalWithOverrides({ internal: { P_prim: 17.61e6 } });
  assert.equal(aboveTrip.highPrimaryPressureTrip, true);
  assert.equal(aboveTrip.az1Active, true);
  assert.equal(aboveTrip.lamps.LAMP_P_PRIM_HIGH_TRIP, true);
});

test('Температура выхода АЗ (> 335 °C), уровень ПГ (< 1.80 и > 2.60 м) и давление 2 контура (> 7.50 МПа)', () => {
  assert.equal(evalWithOverrides({ derived: { T_core_out_C: 335.0 } }).highCoreOutTempTrip, false);
  const highTemp = evalWithOverrides({ derived: { T_core_out_C: 335.01 } });
  assert.equal(highTemp.highCoreOutTempTrip, true);
  assert.equal(highTemp.az1Active, true);

  assert.equal(evalWithOverrides({ derived: { level_sg_m: 1.80 } }).lowSgLevelTrip, false);
  const lowSg = evalWithOverrides({ derived: { level_sg_m: 1.79 } });
  assert.equal(lowSg.lowSgLevelTrip, true);
  assert.equal(lowSg.az1Active, true);

  assert.equal(evalWithOverrides({ derived: { level_sg_m: 2.60 } }).lamps.LAMP_SG_LEVEL_HIGH, false);
  assert.equal(evalWithOverrides({ derived: { level_sg_m: 2.61 } }).lamps.LAMP_SG_LEVEL_HIGH, true);

  assert.equal(evalWithOverrides({ internal: { P_sec: 7.50e6 } }).highSecondaryPressureWarning, false);
  assert.equal(evalWithOverrides({ internal: { P_sec: 7.51e6 } }).highSecondaryPressureWarning, true);
});

test('Защёлкивание АЗ-1/ПЗ-1 при возврате параметров в норму и срабатывание от equipment.scramActive', () => {
  const latched = evalWithOverrides({
    previousAlarms: { az1Active: true, pz1Active: true },
  });
  assert.equal(latched.az1Active, true);
  assert.equal(latched.pz1Active, true);
  assert.equal(latched.highPowerTrip, false);
  assert.equal(latched.lamps.LAMP_AZ1, true);
  assert.equal(latched.lamps.LAMP_PZ1, true);

  const manualScram = evalWithOverrides({
    equipment: { scramActive: true },
  });
  assert.equal(manualScram.az1Active, true);
  assert.equal(manualScram.lamps.LAMP_AZ1, true);
});

test('Комбинированные условия и границы ламп оборудования и сети', () => {
  // Турбина: СК ТП открыты, но расхода пара нет при мощности > 20%
  const noSteamLowPower = evalWithOverrides({
    derived: { D_turb: 0, powerPercent: 20.0 },
  });
  assert.equal(noSteamLowPower.lamps.LAMP_TURBINE_TRIPPED, false);

  const noSteamHighPower = evalWithOverrides({
    derived: { D_turb: 0, powerPercent: 20.1 },
  });
  assert.equal(noSteamHighPower.lamps.LAMP_TURBINE_TRIPPED, true);

  const stopValvesClosed = evalWithOverrides({
    equipment: { turbineStopValvesOpen: false },
  });
  assert.equal(stopValvesClosed.lamps.LAMP_TURBINE_TRIPPED, true);

  // Синхронизация сети: |freq - 50.0| < 0.2
  const freqOut = evalWithOverrides({ derived: { frequency_Hz: 50.2 } });
  assert.equal(freqOut.lamps.LAMP_GRID_SYNC, false);

  const freqOk = evalWithOverrides({ derived: { frequency_Hz: 50.19 } });
  assert.equal(freqOk.lamps.LAMP_GRID_SYNC, true);

  const gridOff = evalWithOverrides({ equipment: { gridBreakerClosed: false } });
  assert.equal(gridOff.lamps.LAMP_GRID_DISCONNECT, true);
  assert.equal(gridOff.lamps.LAMP_GRID_SYNC, false);

  // ГЦН, СУЗ, БРУ, КД, бор
  const plantFlags = evalWithOverrides({
    equipment: {
      rcpStates: [false, true, false, true],
      rodPositionActual: 0.99,
      bruKActual: 0.06,
      bruAActual: 0.06,
      pzrHeaterGroupsActive: 3,
      pzrSprayFlowActual: 5.1,
    },
    inputs: {
      boronInjectionRate: 0.5,
      pzrControlMode: 'MANUAL',
      feedwaterControlMode: 'MANUAL',
    },
  });
  assert.equal(plantFlags.lamps.LAMP_RCP1_OFF, true);
  assert.equal(plantFlags.lamps.LAMP_RCP2_OFF, false);
  assert.equal(plantFlags.lamps.LAMP_RCP3_OFF, true);
  assert.equal(plantFlags.lamps.LAMP_RCP4_OFF, false);
  assert.equal(plantFlags.lamps.LAMP_ROD_TOP, true);
  assert.equal(plantFlags.lamps.LAMP_ROD_BOTTOM, false);
  assert.equal(plantFlags.lamps.LAMP_BRU_K_OPEN, true);
  assert.equal(plantFlags.lamps.LAMP_BRU_A_OPEN, true);
  assert.equal(plantFlags.lamps.LAMP_PZR_HEATERS_FULL, true);
  assert.equal(plantFlags.lamps.LAMP_PZR_SPRAY_ON, true);
  assert.equal(plantFlags.lamps.LAMP_BORON_INJECTION, true);
  assert.equal(plantFlags.lamps.LAMP_PURE_WATER, false);
  assert.equal(plantFlags.lamps.LAMP_AUTO_PRESSURE, false);
  assert.equal(plantFlags.lamps.LAMP_AUTO_LEVEL_SG, false);

  const rodBottomAndPure = evalWithOverrides({
    equipment: { rodPositionActual: 0.01 },
    inputs: { boronInjectionRate: -0.2 },
  });
  assert.equal(rodBottomAndPure.lamps.LAMP_ROD_BOTTOM, true);
  assert.equal(rodBottomAndPure.lamps.LAMP_PURE_WATER, true);

  // Дополнение для ветви LAMP_PZR_HEATERS_FULL по мощности (> 1.8 МВт при < 3 группах)
  assert.equal(
    evalWithOverrides({ equipment: { pzrHeaterGroupsActive: 2, pzrHeaterPowerActual: 1.8 } }).lamps.LAMP_PZR_HEATERS_FULL,
    false,
  );
  assert.equal(
    evalWithOverrides({ equipment: { pzrHeaterGroupsActive: 2, pzrHeaterPowerActual: 1.81 } }).lamps.LAMP_PZR_HEATERS_FULL,
    true,
  );
});
