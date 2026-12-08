import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  composeAndValidateThaiName,
  splitThaiFullName,
  splitThaiNamePrefix,
  stripDuplicateThaiPrefix,
  validateDisplayName,
  validatePhone,
  validateLineId,
} from "../profileValidation";

describe("profileValidation", () => {
  describe("splitThaiNamePrefix", () => {
    it("splits longer prefix นางสาว before นาง", () => {
      assert.deepEqual(splitThaiNamePrefix("นางสาวมินตรา โชคดี"), {
        prefix: "นางสาว",
        body: "มินตรา โชคดี",
      });
    });

    it("splits นาง and นาย correctly", () => {
      assert.deepEqual(splitThaiNamePrefix("  นางสมศรี ใจดี  "), {
        prefix: "นาง",
        body: "สมศรี ใจดี",
      });
      assert.deepEqual(splitThaiNamePrefix("นายกิตติพงศ์ ใจดี"), {
        prefix: "นาย",
        body: "กิตติพงศ์ ใจดี",
      });
    });

    it("falls back to นาย when no Thai prefix is present", () => {
      assert.deepEqual(splitThaiNamePrefix("กิตติพงศ์ ใจดี"), {
        prefix: "นาย",
        body: "กิตติพงศ์ ใจดี",
      });
    });
  });

  describe("splitThaiFullName", () => {
    it("splits normal Thai full names cleanly", () => {
      assert.deepEqual(splitThaiFullName("นางสาวมินตรา โชคดี"), {
        prefix: "นางสาว",
        firstName: "มินตรา",
        lastName: "โชคดี",
      });
    });

    it("preserves compound surnames with spaces like ณ อุบล", () => {
      assert.deepEqual(splitThaiFullName("นายกิตติพงศ์ ณ อุบล"), {
        prefix: "นาย",
        firstName: "กิตติพงศ์",
        lastName: "ณ อุบล",
      });
    });
  });

  describe("stripDuplicateThaiPrefix", () => {
    it("strips duplicate leading Thai prefixes when remainder is non-empty", () => {
      assert.equal(stripDuplicateThaiPrefix("นายกิตติพงศ์"), "กิตติพงศ์");
      assert.equal(stripDuplicateThaiPrefix("นางสาวกานดา"), "กานดา");
      assert.equal(stripDuplicateThaiPrefix("สมชาย"), "สมชาย");
    });

    it("keeps word if stripping would leave an empty string", () => {
      assert.equal(stripDuplicateThaiPrefix("นาย"), "นาย");
    });
  });

  describe("composeAndValidateThaiName", () => {
    it("composes valid names, strips duplicate prefixes, and preserves compound surnames", () => {
      const res = composeAndValidateThaiName({
        prefix: "นาย",
        firstName: "นายกิตติพงศ์",
        lastName: " ณ  อุบล ",
      });
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.firstName, "กิตติพงศ์");
        assert.equal(res.lastName, "ณ อุบล");
        assert.equal(res.normalized, "นายกิตติพงศ์ ณ อุบล");
      }
    });

    it("returns targeted field errors for missing/invalid firstName or lastName", () => {
      const missingFirst = composeAndValidateThaiName({
        prefix: "นาย",
        firstName: "ก",
        lastName: "ใจดี",
      });
      assert.equal(missingFirst.ok, false);
      if (!missingFirst.ok) assert.equal(missingFirst.field, "firstName");

      const missingLast = composeAndValidateThaiName({
        prefix: "นาย",
        firstName: "กิตติพงศ์",
        lastName: "",
      });
      assert.equal(missingLast.ok, false);
      if (!missingLast.ok) assert.equal(missingLast.field, "lastName");

      const tooLongLast = composeAndValidateThaiName({
        prefix: "นาย",
        firstName: "กิตติพงศ์",
        lastName: "ก".repeat(46),
      });
      assert.equal(tooLongLast.ok, false);
      if (!tooLongLast.ok) assert.equal(tooLongLast.field, "lastName");
    });
  });

  describe("validateDisplayName", () => {
    it("normalizes whitespace and accepts valid Thai names", () => {
      const res = validateDisplayName("  นายกิตติพงศ์   ใจดี  ");
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.normalized, "นายกิตติพงศ์ ใจดี");
      }
    });

    it("rejects empty or 1-char names, too-long names, and control chars", () => {
      assert.equal(validateDisplayName("ก").ok, false);
      assert.equal(validateDisplayName("ก".repeat(101)).ok, false);
      assert.equal(validateDisplayName("นาย\u0007สมชาย").ok, false);
    });
  });

  describe("validatePhone", () => {
    it("returns null for empty or whitespace inputs", () => {
      assert.deepEqual(validatePhone(""), { ok: true, normalized: null });
      assert.deepEqual(validatePhone("   "), { ok: true, normalized: null });
      assert.deepEqual(validatePhone(null), { ok: true, normalized: null });
    });

    it("normalizes hyphens/spaces for 9-digit and 10-digit Thai numbers", () => {
      assert.deepEqual(validatePhone("081-234-5678"), {
        ok: true,
        normalized: "0812345678",
      });
      assert.deepEqual(validatePhone("045 262 345"), {
        ok: true,
        normalized: "045262345",
      });
    });

    it("rejects non-0 prefix, too short, too long, or letters", () => {
      assert.equal(validatePhone("812345678").ok, false);
      assert.equal(validatePhone("0812345").ok, false);
      assert.equal(validatePhone("081234567890").ok, false);
      assert.equal(validatePhone("081-abc-5678").ok, false);
    });
  });

  describe("validateLineId", () => {
    it("returns null for empty inputs", () => {
      assert.deepEqual(validateLineId(""), { ok: true, normalized: null });
      assert.deepEqual(validateLineId("  "), { ok: true, normalized: null });
    });

    it("accepts valid LINE IDs", () => {
      assert.deepEqual(validateLineId("  kitti_dev.01 "), {
        ok: true,
        normalized: "kitti_dev.01",
      });
      assert.deepEqual(validateLineId("@utc-team"), {
        ok: true,
        normalized: "@utc-team",
      });
    });

    it("rejects too short, too long, or invalid characters", () => {
      assert.equal(validateLineId("a").ok, false);
      assert.equal(validateLineId("a".repeat(51)).ok, false);
      assert.equal(validateLineId("line id").ok, false);
      assert.equal(validateLineId("ภาษาไทย").ok, false);
    });
  });
});
