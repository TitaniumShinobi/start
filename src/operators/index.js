export const OPERATORS = Object.freeze([
  'OBSERVE',
  'ASSESS',
  'DECIDE',
  'ACT',
  'VERIFY',
]);

export function assertOperator(operator) {
  if (!OPERATORS.includes(operator)) throw new TypeError(`unknown operator: ${operator}`);
  return operator;
}

export function executionOrder(operators) {
  return [...operators].map(assertOperator).sort((a, b) => OPERATORS.indexOf(a) - OPERATORS.indexOf(b));
}
