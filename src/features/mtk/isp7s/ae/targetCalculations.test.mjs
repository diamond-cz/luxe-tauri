import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../../../../../tests/helpers/load-pure-ts.mjs";

const ae = await loadPureTsModule(new URL("./targetCalculations.ts", import.meta.url));
const curve = (x0, x1, y0, y1) => ({ x0, x1, y0, y1, fields: {} });

function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test("NS interpolation preserves descending axes, endpoints and unavailable inputs", () => {
  const source = freeze(curve(10, 0, 1024, 0));
  for (const [x, expected] of [[-1, 0], [0, 0], [2.5, 256], [10, 1024], [11, 1024]]) {
    assert.equal(ae.interpolateNsProbabilityCurve(source, x), expected);
  }
  assert.ok(Number.isNaN(ae.interpolateNsProbabilityCurve(curve(1, 1, 0, 1024), 1)));
  assert.ok(Number.isNaN(ae.interpolateNsProbabilityCurve(source, NaN)));
});

test("NS area applies flat then sky probability and uses edited DT bounds", () => {
  const source = freeze({ bvValues: [0, 10], thdValues: [100, 200],
    flatSettings: { flatThd: { value: 50 } }, flatProb: curve(0, 10, 0, 1024),
    skyProb: curve(0, 10, 0, 1024) });
  assert.deepEqual(ae.calculateNsAreaComputation(source, 5, 5), {
    interpolatedThd: 150, flatThd: 50, interpolatedProb: 512,
    flatMixedThd: 100, interpolatedSkyProb: 512, finalThd: 75,
  });
  assert.deepEqual(ae.calculateNsTargetTerm(400, { id: "DT", thd: "999", y: "100" },
    { low: 50, limit: 100 }, null), { thd: 50, y: 100, rawTarget: 200, target: 100 });
  assert.ok(Number.isNaN(ae.calculateNsTargetTerm(400, { id: "DT", thd: "999", y: "100" }, null, null).target));
  assert.ok(Number.isNaN(ae.calculateNsTargetTerm(400, { id: "BT", thd: "50", y: "0" }, null, null).target));
  assert.ok(Number.isNaN(ae.calculateNsAreaComputation(null, 0, 0).finalThd));
});

test("Normal target distinguishes inactive missing terms from missing active terms", () => {
  assert.deepEqual(ae.calculateNormalWeightedTarget([100, NaN], [2, 0]), { target: 100, weight: 2 });
  for (const [targets, weights] of [[[100, NaN], [2, 1]], [[100], [-1]], [[100], [0]], [[100], [1, 2]]]) {
    assert.ok(Number.isNaN(ae.calculateNormalWeightedTarget(targets, weights).target));
  }
  const input = freeze({ mainTarget: 100, mainWeight: 1, hsTargets: [200, NaN, NaN], hsWeights: [1, 0, 0], nsTarget: 300, nsProb: 512 });
  const result = ae.calculateParameterNormalTargetFormula(input);
  assert.equal(result.mtHsTarget, 150);
  assert.equal(result.finalTarget, 225);
  assert.ok(Number.isNaN(ae.calculateParameterNormalTargetFormula({ ...input, nsProb: 1025 }).finalTarget));
});

test("HS and Face matrix interpolation retain axis identity and existing missing-corner policy", () => {
  const source = freeze({ rowHeaders: [10, 0], columnHeaders: [10, 0], values: [[40, 20], [20, 0]] });
  for (const calculate of [ae.interpolateHsAreaSource, ae.interpolateFaceBvDrTableSource]) {
    assert.equal(calculate(source, 5, 5), 20);
    assert.equal(calculate(source, -1, -1), 0);
    assert.equal(calculate({ ...source, values: [[NaN, 20], [20, 0]] }, 5, 5), 40 / 3);
    assert.ok(Number.isNaN(calculate(source, NaN, 5)));
  }
  const weights = freeze({ bvAxis: [0, 10], midAxis: [0, 10], drB2dRows: [[0, 10], [0, 10]],
    values: [[[[0], [10]], [[20], [30]]], [[[40], [50]], [[60], [70]]]] });
  assert.equal(ae.interpolateHsWeightSource(weights, 0, 5, 5, 5), 35);
});

test("HS final-Y preserves GreenS delta and missing-value propagation", () => {
  const tags = freeze({ [ae.HS_Y_EXIF_KEYS.BT_ORIG]: "100", [ae.HS_Y_EXIF_KEYS.BT_OECORR]: "120", [ae.HS_Y_EXIF_KEYS.BT_FINAL]: "125" });
  assert.deepEqual(ae.hsYFinalYComparison(tags, 30), {
    exifBtFinalY: 125, greenSuppressDelta: 5, parameterCorrectedY: 130, parameterBtFinalY: 135,
  });
  assert.ok(Number.isNaN(ae.hsYFinalYComparison({}, 30).parameterBtFinalY));
});

test("Touch interpolation and numeric readers retain boundaries and aliases", () => {
  assert.deepEqual([-1, 0, 2000, 4000, 5000].map(bv => ae.interpolateTouchMeterTarget(bv, 100, 300)), [100, 100, 200, 300, 300]);
  assert.ok(Number.isNaN(ae.interpolateTouchMeterTarget(NaN, 100, 300)));
  assert.equal(ae.readTomlValue({ Ae_Tag_Cwv: " 12.5 " }, "AE_TAG_CWV"), "12.5");
  assert.equal(ae.readTomlValue({ AE_TAG_CWV: "invalid" }, "AE_TAG_CWV"), null);
});
