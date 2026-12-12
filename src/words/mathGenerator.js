/**
 * Deterministic Math Statement Generator for Where's Wordo — Math Mode.
 * Produces exact integer-evaluated equations (`=`, `≠`) and inequalities
 * (`>`, `<`, `≥`, `≤`) across 4 escalating difficulty tiers, with guaranteed
 * mathematical truth invariants and educational correction hints.
 */

export const RELATIONS = ['=', '>', '<', '≥', '≤', '≠'];

/**
 * Evaluate `lhs <op> rhs` with exact integer arithmetic.
 * @param {number} lhs
 * @param {string} op
 * @param {number} rhs
 * @returns {boolean}
 */
export function evaluateRelation(lhs, op, rhs) {
  switch (op) {
    case '=':
      return lhs === rhs;
    case '≠':
      return lhs !== rhs;
    case '>':
      return lhs > rhs;
    case '<':
      return lhs < rhs;
    case '≥':
      return lhs >= rhs;
    case '≤':
      return lhs <= rhs;
    default:
      return false;
  }
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Generate a clean LHS expression + exact integer value for a given tier (1..4).
 * @param {() => number} rng
 * @param {number} tier
 * @returns {{ expr: string, value: number, trapValue?: number, trapHint?: string }}
 */
function buildExpression(rng, tier) {
  if (tier <= 1) {
    const kind = Math.floor(rng() * 3);
    if (kind === 0) {
      const a = randInt(rng, 2, 12);
      const b = randInt(rng, 2, 12);
      return { expr: `${a}+${b}`, value: a + b };
    }
    if (kind === 1) {
      const a = randInt(rng, 6, 18);
      const b = randInt(rng, 2, a - 1);
      return { expr: `${a}-${b}`, value: a - b };
    }
    const a = randInt(rng, 2, 8);
    const b = randInt(rng, 2, 6);
    return { expr: `${a}×${b}`, value: a * b };
  }

  if (tier === 2) {
    const kind = Math.floor(rng() * 4);
    if (kind === 0) {
      const a = randInt(rng, 3, 12);
      const b = randInt(rng, 2, 9);
      return { expr: `${a}×${b}`, value: a * b };
    }
    if (kind === 1) {
      const b = randInt(rng, 2, 9);
      const q = randInt(rng, 2, 12);
      return { expr: `${b * q}÷${b}`, value: q };
    }
    if (kind === 2) {
      const a = randInt(rng, 11, 29);
      const b = randInt(rng, 6, 19);
      return { expr: `${a}+${b}`, value: a + b };
    }
    const a = randInt(rng, 18, 45);
    const b = randInt(rng, 7, a - 3);
    return { expr: `${a}-${b}`, value: a - b };
  }

  if (tier === 3) {
    const kind = Math.floor(rng() * 4);
    if (kind === 0) {
      // Order-of-operations expression: a + b × c
      const a = randInt(rng, 2, 9);
      const b = randInt(rng, 2, 7);
      const c = randInt(rng, 2, 6);
      return {
        expr: `${a}+${b}×${c}`,
        value: a + b * c,
        trapValue: (a + b) * c,
        trapHint: 'Multiply before adding',
      };
    }
    if (kind === 1) {
      // Tricky multiplication tables
      const a = randInt(rng, 6, 13);
      const b = randInt(rng, 6, 12);
      return { expr: `${a}×${b}`, value: a * b };
    }
    if (kind === 2) {
      // Exact division + addition
      const b = randInt(rng, 3, 9);
      const q = randInt(rng, 3, 12);
      const c = randInt(rng, 2, 8);
      return { expr: `${b * q}÷${b}+${c}`, value: q + c };
    }
    const a = randInt(rng, 24, 58);
    const b = randInt(rng, 13, 39);
    return { expr: `${a}+${b}`, value: a + b };
  }

  // Tier 4: squares, parentheses, and multi-op expressions
  const kind = Math.floor(rng() * 4);
  if (kind === 0) {
    const a = randInt(rng, 3, 9);
    const b = randInt(rng, 2, 9);
    const sign = rng() < 0.5 ? '+' : '-';
    const val = sign === '+' ? a * a + b : a * a - b;
    return {
      expr: `${a}²${sign}${b}`,
      value: val,
      trapValue: sign === '+' ? a * 2 + b : a * 2 - b,
      trapHint: `${a}² = ${a * a}`,
    };
  }
  if (kind === 1) {
    const a = randInt(rng, 2, 6);
    const b = randInt(rng, 2, 7);
    const c = randInt(rng, 2, 6);
    return {
      expr: `${a}×(${b}+${c})`,
      value: a * (b + c),
      trapValue: a * b + c,
      trapHint: 'Parentheses first',
    };
  }
  if (kind === 2) {
    const a = randInt(rng, 2, 8);
    const b = randInt(rng, 2, 8);
    const c = randInt(rng, 2, 7);
    return {
      expr: `${a}×${b}-${c}`,
      value: a * b - c,
    };
  }
  const b = randInt(rng, 3, 8);
  const q = randInt(rng, 4, 12);
  const c = randInt(rng, 2, 6);
  return {
    expr: `${b * q}÷${b}×${c}`,
    value: q * c,
  };
}

export class MathGenerator {
  /**
   * Generate a strictly TRUE math statement (equation or inequality).
   * @param {() => number} rng
   * @param {number} [minTier=1]
   * @param {number} [maxTier=2]
   * @returns {{ text: string, lhsExpr: string, op: string, rhsExpr: string, lhsVal: number, rhsVal: number }}
   */
  generateValid(rng, minTier = 1, maxTier = 2) {
    const tier = randInt(rng, Math.max(1, minTier), Math.min(4, maxTier));
    const lhs = buildExpression(rng, tier);

    // Choose relation: ~50% inequalities (`>`, `<`, `≥`, `≤`), ~40% `=`, ~10% `≠` (tier 2+)
    const ops = tier <= 1 ? ['=', '>', '<', '>', '<'] : ['=', '=', '>', '<', '≥', '≤', '≠'];
    const op = pick(rng, ops);

    let rhsVal = lhs.value;
    let rhsExpr = String(rhsVal);

    if (op === '>') {
      const margin = tier <= 1 ? randInt(rng, 2, 5) : randInt(rng, 1, 4);
      rhsVal = lhs.value - margin;
      rhsExpr = String(rhsVal);
    } else if (op === '<') {
      const margin = tier <= 1 ? randInt(rng, 2, 5) : randInt(rng, 1, 4);
      rhsVal = lhs.value + margin;
      rhsExpr = String(rhsVal);
    } else if (op === '≥') {
      const margin = rng() < 0.45 ? 0 : randInt(rng, 1, 4);
      rhsVal = lhs.value - margin;
      rhsExpr = String(rhsVal);
    } else if (op === '≤') {
      const margin = rng() < 0.45 ? 0 : randInt(rng, 1, 4);
      rhsVal = lhs.value + margin;
      rhsExpr = String(rhsVal);
    } else if (op === '≠') {
      const delta = (rng() < 0.5 ? -1 : 1) * randInt(rng, 1, 4);
      rhsVal = lhs.value + delta;
      rhsExpr = String(rhsVal);
    }

    // On Tier 4, occasionally use an expression on the RHS too (e.g., 3×5 > 2×7)
    if (tier >= 4 && (op === '>' || op === '<') && rng() < 0.35) {
      const rhsObj = buildExpression(rng, 1);
      if (evaluateRelation(lhs.value, op, rhsObj.value)) {
        rhsVal = rhsObj.value;
        rhsExpr = rhsObj.expr;
      }
    }

    // Hard correctness assertion
    if (!evaluateRelation(lhs.value, op, rhsVal)) {
      return {
        text: `${lhs.expr} = ${lhs.value}`,
        lhsExpr: lhs.expr,
        op: '=',
        rhsExpr: String(lhs.value),
        lhsVal: lhs.value,
        rhsVal: lhs.value,
      };
    }

    return {
      text: `${lhs.expr} ${op} ${rhsExpr}`,
      lhsExpr: lhs.expr,
      op,
      rhsExpr,
      lhsVal: lhs.value,
      rhsVal,
    };
  }

  /**
   * Generate a strictly FALSE math statement with difficulty-appropriate subtlety
   * and an educational correction tooltip.
   * @param {() => number} rng
   * @param {number} [tier=2]
   * @returns {{ text: string, decoyType: string, correction: { word: string, hint: string } }}
   */
  generateFalse(rng, tier = 2) {
    const clampedTier = Math.max(1, Math.min(4, tier));
    const lhs = buildExpression(rng, clampedTier);

    // Order-of-operations / exponent trap when available on Tier 3+
    if (
      clampedTier >= 3 &&
      lhs.trapValue !== undefined &&
      lhs.trapValue !== lhs.value &&
      rng() < 0.45
    ) {
      const text = `${lhs.expr} = ${lhs.trapValue}`;
      return {
        text,
        decoyType: 'misspelling',
        correction: {
          word: `${lhs.expr} = ${lhs.value}`,
          hint: lhs.trapHint || `${lhs.expr} = ${lhs.value}`,
        },
      };
    }

    const ops = clampedTier <= 1 ? ['=', '>', '<', '>', '<'] : ['=', '=', '>', '<', '≥', '≤', '≠'];
    const op = pick(rng, ops);
    let rhsVal = lhs.value;
    let hint = `${lhs.expr} = ${lhs.value}`;

    const bigOffset = () => (rng() < 0.5 ? -1 : 1) * randInt(rng, 4, 9);
    const medOffset = () => (rng() < 0.5 ? -1 : 1) * randInt(rng, 2, 4);
    const subtleOffset = () => (rng() < 0.5 ? -1 : 1) * randInt(rng, 1, 2);

    if (op === '=') {
      const delta =
        clampedTier <= 1 ? bigOffset() : clampedTier === 2 ? medOffset() : subtleOffset();
      rhsVal = lhs.value + delta;
      hint = `${lhs.expr} = ${lhs.value}`;
    } else if (op === '>') {
      // False when lhs <= rhsVal (boundary equal on Tier 3+!)
      const extra = clampedTier >= 3 && rng() < 0.5 ? 0 : randInt(rng, 1, clampedTier <= 1 ? 6 : 3);
      rhsVal = lhs.value + extra;
      hint =
        extra === 0
          ? `${lhs.expr} equals ${rhsVal} (not >)`
          : `${lhs.expr} = ${lhs.value} (< ${rhsVal})`;
    } else if (op === '<') {
      // False when lhs >= rhsVal
      const extra = clampedTier >= 3 && rng() < 0.5 ? 0 : randInt(rng, 1, clampedTier <= 1 ? 6 : 3);
      rhsVal = lhs.value - extra;
      hint =
        extra === 0
          ? `${lhs.expr} equals ${rhsVal} (not <)`
          : `${lhs.expr} = ${lhs.value} (> ${rhsVal})`;
    } else if (op === '≥') {
      const extra = randInt(rng, 1, clampedTier <= 2 ? 4 : 2);
      rhsVal = lhs.value + extra;
      hint = `${lhs.expr} = ${lhs.value} (< ${rhsVal})`;
    } else if (op === '≤') {
      const extra = randInt(rng, 1, clampedTier <= 2 ? 4 : 2);
      rhsVal = lhs.value - extra;
      hint = `${lhs.expr} = ${lhs.value} (> ${rhsVal})`;
    } else {
      // '≠' is false only when lhs === rhsVal
      rhsVal = lhs.value;
      hint = `${lhs.expr} equals ${rhsVal}`;
    }

    // Hard invariant: must be strictly false
    if (evaluateRelation(lhs.value, op, rhsVal)) {
      rhsVal = lhs.value + 3;
      return {
        text: `${lhs.expr} = ${rhsVal}`,
        decoyType: 'misspelling',
        correction: { word: `${lhs.expr} = ${lhs.value}`, hint: `${lhs.expr} = ${lhs.value}` },
      };
    }

    return {
      text: `${lhs.expr} ${op} ${rhsVal}`,
      decoyType: clampedTier <= 1 ? 'gobbledygook' : 'misspelling',
      correction: {
        word: `${lhs.expr} = ${lhs.value}`,
        hint,
      },
    };
  }

  /**
   * Generate a Twin Contrast pair: a true math statement and a closely related
   * false twin sharing the same LHS expression!
   * @param {() => number} rng
   * @param {number} [tier=3]
   */
  generateTwinContrast(rng, tier = 3) {
    const valid = this.generateValid(rng, Math.max(1, tier - 1), tier);
    let falseRhs = valid.lhsVal + (rng() < 0.5 ? 1 : -1);
    let falseOp = valid.op;
    if (valid.op === '>') {
      falseRhs = valid.lhsVal + randInt(rng, 0, 2);
    } else if (valid.op === '<') {
      falseRhs = valid.lhsVal - randInt(rng, 0, 2);
    } else if (valid.op === '≥') {
      falseRhs = valid.lhsVal + randInt(rng, 1, 2);
    } else if (valid.op === '≤') {
      falseRhs = valid.lhsVal - randInt(rng, 1, 2);
    } else if (valid.op === '≠') {
      falseRhs = valid.lhsVal;
    }
    if (evaluateRelation(valid.lhsVal, falseOp, falseRhs)) {
      falseOp = '=';
      falseRhs = valid.lhsVal + 2;
    }
    return {
      valid: valid.text,
      decoy: `${valid.lhsExpr} ${falseOp} ${falseRhs}`,
      hint: `${valid.lhsExpr} = ${valid.lhsVal}`,
    };
  }
}
