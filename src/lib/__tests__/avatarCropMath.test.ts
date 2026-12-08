import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeBaseCoverScale,
  normalizeRotationDeg,
  clampCropOffset,
  scaleOffsetForViewport,
} from "../avatarCropMath";

describe("avatarCropMath", () => {
  describe("computeBaseCoverScale", () => {
    it("computes cover scale from shortest image side", () => {
      assert.equal(computeBaseCoverScale(1000, 500, 280), 280 / 500);
      assert.equal(computeBaseCoverScale(500, 1000, 280), 280 / 500);
      assert.equal(computeBaseCoverScale(560, 560, 280), 0.5);
    });

    it("guards invalid zero or negative dimensions", () => {
      assert.equal(computeBaseCoverScale(0, 500, 280), 1);
      assert.equal(computeBaseCoverScale(500, 500, 0), 1);
    });
  });

  describe("normalizeRotationDeg", () => {
    it("wraps angles cleanly into (-180, 180]", () => {
      assert.equal(normalizeRotationDeg(0), 0);
      assert.equal(normalizeRotationDeg(90), 90);
      assert.equal(normalizeRotationDeg(180), 180);
      assert.equal(normalizeRotationDeg(-180), 180);
      assert.equal(normalizeRotationDeg(270), -90);
      assert.equal(normalizeRotationDeg(-270), 90);
      assert.equal(normalizeRotationDeg(360), 0);
    });
  });

  describe("clampCropOffset", () => {
    it("locks square image at zoom 1 to (0, 0) at 0, 45, and 90 degrees", () => {
      for (const rotationDeg of [0, 45, 90]) {
        const res = clampCropOffset({
          offsetX: 80,
          offsetY: -60,
          imgWidth: 600,
          imgHeight: 600,
          viewportSize: 280,
          zoom: 1,
          rotationDeg,
        });
        assert.ok(Math.abs(res.offsetX) < 1e-9);
        assert.ok(Math.abs(res.offsetY) < 1e-9);
      }
    });

    it("allows horizontal pan up to +/-140 for 1000x500 landscape on 280px viewport at zoom 1, 0 deg", () => {
      const res = clampCropOffset({
        offsetX: 300,
        offsetY: 120,
        imgWidth: 1000,
        imgHeight: 500,
        viewportSize: 280,
        zoom: 1,
        rotationDeg: 0,
      });
      assert.ok(Math.abs(res.offsetX - 140) < 1e-6);
      assert.ok(Math.abs(res.offsetY) < 1e-6);
    });

    it("allows vertical pan up to +/-140 when 1000x500 image is rotated 90 deg", () => {
      const res = clampCropOffset({
        offsetX: 120,
        offsetY: -300,
        imgWidth: 1000,
        imgHeight: 500,
        viewportSize: 280,
        zoom: 1,
        rotationDeg: 90,
      });
      assert.ok(Math.abs(res.offsetX) < 1e-6);
      assert.ok(Math.abs(res.offsetY + 140) < 1e-6);
    });

    it("expands allowed pan range at zoom 2x", () => {
      // 500x500 image at zoom 2 on 280px viewport: total scaled size = 560, max pan = 280 - 140 = 140
      const res = clampCropOffset({
        offsetX: 200,
        offsetY: -200,
        imgWidth: 500,
        imgHeight: 500,
        viewportSize: 280,
        zoom: 2,
        rotationDeg: 0,
      });
      assert.ok(Math.abs(res.offsetX - 140) < 1e-6);
      assert.ok(Math.abs(res.offsetY + 140) < 1e-6);
    });
  });

  describe("scaleOffsetForViewport", () => {
    it("scales offset proportionally from 280 to 512", () => {
      const scaled = scaleOffsetForViewport({ offsetX: 70, offsetY: -35 }, 280, 512);
      assert.ok(Math.abs(scaled.offsetX - 128) < 1e-6);
      assert.ok(Math.abs(scaled.offsetY + 64) < 1e-6);
    });
  });
});
