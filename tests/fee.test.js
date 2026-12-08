const { toCents, calculateFee, calculateFeeCents } = require('../src/fee');

describe('calculateFee', () => {
  // The expected results given in the brief.
  test.each([
    [10.0, 2.0],
    [50.0, 2.0],
    [66.67, 2.0],
    [100.0, 3.0],
    [1000.0, 30.0],
  ])('fee for USD %s is USD %s (cases from the brief)', (amount, expectedFee) => {
    expect(calculateFee(amount)).toBe(expectedFee);
  });

  test('applies the USD 2.00 minimum when 3% is below it', () => {
    expect(calculateFee(66.66)).toBe(2.0); // 3% = 1.9998
  });

  test('charges 3% once it is above the minimum', () => {
    expect(calculateFee(66.84)).toBe(2.01); // 3% = 2.0052
  });

  test('rounds half a cent up', () => {
    expect(calculateFee(120.5)).toBe(3.62); // 3% = 3.615
  });

  test('rounds below half a cent down', () => {
    expect(calculateFee(100.1)).toBe(3.0); // 3% = 3.003
  });

  test('accepts amounts given as strings', () => {
    expect(calculateFee('250.00')).toBe(7.5);
  });

  test.each([0, -10, NaN, Infinity, 10.005, 'abc', '', null, undefined, {}])(
    'rejects invalid amount %p',
    (amount) => {
      expect(() => calculateFee(amount)).toThrow(TypeError);
    }
  );
});

describe('calculateFeeCents', () => {
  test('works in whole cents', () => {
    expect(calculateFeeCents(12050)).toBe(362);
    expect(calculateFeeCents(100000)).toBe(3000);
  });

  test('rejects cents that are not whole numbers', () => {
    expect(() => calculateFeeCents(100.5)).toThrow(TypeError);
  });
});

describe('toCents', () => {
  test('converts dollars to whole cents without floating point errors', () => {
    expect(toCents(66.67)).toBe(6667);
    expect(toCents(0.29)).toBe(29); // 0.29 * 100 is 28.999999999999996 in floating point
    expect(toCents('120.5')).toBe(12050);
    expect(toCents(1000)).toBe(100000);
  });
});