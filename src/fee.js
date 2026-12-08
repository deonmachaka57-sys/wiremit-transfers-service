// Fee calculation for Wiremit transfers.
//
// Rule: the fee is 3% of the amount, rounded to the nearest cent
// (half a cent rounds up), with a minimum fee of USD 2.00.
//
// Problems fixed from the original Python version:
//   1. It used 0.3 (30%) instead of 0.03 (3%).
//   2. `fee == 2` compared the fee to 2 instead of setting it,
//      so the minimum fee was never applied.
//   3. round(fee) rounded to whole dollars instead of to cents.
//   4. It did the maths in floating point, which cannot store most
//      cent values exactly (0.1 + 0.2 !== 0.3 in JavaScript).
//
// To avoid floating point errors, all the maths here is done on
// whole numbers of cents. USD 120.50 is 12050 cents.

const FEE_PERCENT = 3;
const MINIMUM_FEE_CENTS = 200; // USD 2.00

// Converts a dollar amount such as 120.5 or "120.50" to whole cents (12050).
// Throws if the value is not a positive amount with at most 2 decimal places.
function toCents(amount) {
  const text = typeof amount === 'number' ? String(amount) : amount;

  // Accepts 100, 100.5 and 100.50, but not 100.505, -5, 1e3 or "abc".
  if (typeof text !== 'string' || !/^\d+(\.\d{1,2})?$/.test(text.trim())) {
    throw new TypeError('Amount must be a positive number with at most 2 decimal places');
  }

  const [dollars, decimals = ''] = text.trim().split('.');
  return Number(dollars) * 100 + Number(decimals.padEnd(2, '0'));
}

// Converts whole cents back to a dollar number: 362 -> 3.62.
function fromCents(cents) {
  return cents / 100;
}

// Fee in cents for an amount in cents.
function calculateFeeCents(amountCents) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new TypeError('Amount in cents must be a positive whole number');
  }

  // 3% of the amount, rounded half up to the nearest cent, using only
  // whole-number maths: adding 50 before dividing by 100 rounds .5 up.
  const percentFeeCents = Math.floor((amountCents * FEE_PERCENT + 50) / 100);

  return Math.max(percentFeeCents, MINIMUM_FEE_CENTS);
}

// Fee in dollars for an amount in dollars: calculateFee(100) -> 3.
function calculateFee(amount) {
  return fromCents(calculateFeeCents(toCents(amount)));
}

module.exports = {
  FEE_PERCENT,
  MINIMUM_FEE_CENTS,
  toCents,
  fromCents,
  calculateFeeCents,
  calculateFee,
};