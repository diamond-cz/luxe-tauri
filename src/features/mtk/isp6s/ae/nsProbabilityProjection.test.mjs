import assert from "node:assert/strict";
import test from "node:test";
import { tsModuleRuntime } from "../../../../../tests/helpers/ts-module-runtime.mjs";
const load = tsModuleRuntime();
const { projectNsProbability, nsProbabilityChartData } = load("src/features/mtk/isp6s/ae/nsProbabilityProjection.ts");
const curve = (x0, x1, y0, y1) => Object.freeze({ x0, x1, y0, y1, fields: Object.freeze({}) });
const normal = Object.freeze({ bv: curve(0, 100, 0, 1024), cdf: curve(0, 100, 0, 1024) });

test("NS Probability projection golden: interior, endpoints, descending axes, fractional output and no domain clamp", () => {
  for (const [bv, cdf, expected] of [
    [25, 50, { bvProb: 256, cdfProb: 512, computedProb: 128 }],
    [-100, 200, { bvProb: 0, cdfProb: 1024, computedProb: 0 }],
    [100, 100, { bvProb: 1024, cdfProb: 1024, computedProb: 1024 }],
  ]) assert.deepEqual(projectNsProbability(normal, bv, cdf), expected);
  assert.deepEqual(projectNsProbability({ bv: curve(100, 0, 0, 1024), cdf: normal.cdf }, 25, 50),
    { bvProb: 768, cdfProb: 512, computedProb: 384 });
  assert.deepEqual(projectNsProbability({ bv: curve(0, 100, 1, 2), cdf: curve(0, 100, 3, 4) }, 50, 50),
    { bvProb: 1.5, cdfProb: 3.5, computedProb: 0.005126953125 });
  assert.deepEqual(projectNsProbability({ bv: curve(0, 100, -100, 2048), cdf: curve(0, 100, 1024, 1024) }, 100, 50),
    { bvProb: 2048, cdfProb: 1024, computedProb: 2048 }, "render clipping must not become numerical clamping");
});

test("NS Probability projection golden: missing, NaN and equal-axis data stays unavailable", () => {
  for (const source of [null, { bv: curve(1, 1, 0, 1024), cdf: normal.cdf }, { bv: curve(0, 100, NaN, 1024), cdf: normal.cdf }])
    assert.ok(Number.isNaN(projectNsProbability(source, 50, 50).computedProb));
  assert.deepEqual(projectNsProbability(normal, NaN, 50), { bvProb: NaN, cdfProb: 512, computedProb: NaN });
});

test("NS Probability chart-data golden: original axis padding and descending endpoint identity, no screen coordinates", () => {
  const fit = nsProbabilityChartData(normal.bv, 50, "bv", true);
  assert.deepEqual([fit.xMin, fit.xMax, fit.yMin, fit.yMax, fit.currentYValue], [-14.000000000000002, 114, 0, 1228.8, 512]);
  assert.deepEqual([nsProbabilityChartData(normal.bv, 50, "bv", false).xMin, nsProbabilityChartData(normal.bv, 50, "cdf", false).xMin], [-28.000000000000004, -12]);
  const descending = nsProbabilityChartData(curve(100, 0, 0, 1024), 50, "bv", true);
  assert.deepEqual(descending.endpoints, { left: { x: 0, y: 1024, label: "X1", yLabel: "Y1" }, right: { x: 100, y: 0, label: "X0", yLabel: "Y0" } });
  assert.equal("xToPx" in fit, false); assert.equal("viewport" in fit, false);
  const missing = nsProbabilityChartData(null, NaN, "bv", false);
  assert.deepEqual([missing.axis, missing.endpoints, missing.xMin, missing.xMax, missing.yMax], [null, null, -286.72, 1310.72, 1228.8]);
  assert.ok(Number.isNaN(missing.currentYValue));
  const narrow = nsProbabilityChartData(curve(10, 10.5, 0, 1), 10.25, "bv", true);
  assert.deepEqual([narrow.xMin, narrow.xMax], [9, 11.5], "minimum padding remains one unit");
});
