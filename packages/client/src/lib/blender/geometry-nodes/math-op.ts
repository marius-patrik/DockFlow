export function mathOp(op: string, a: number, b: number): number {
  switch (op) {
    case 'subtract':
      return a - b;
    case 'multiply':
      return a * b;
    case 'divide':
      return b === 0 ? 0 : a / b;
    case 'power':
      return a ** b;
    case 'logarithm':
      return a > 0 && b > 0 && b !== 1 ? Math.log(a) / Math.log(b) : 0;
    case 'sqrt':
      return Math.sqrt(Math.max(0, a));
    case 'inverseSqrt':
      return a > 0 ? 1 / Math.sqrt(a) : 0;
    case 'absolute':
      return Math.abs(a);
    case 'exponent':
      return Math.exp(a);
    case 'minimum':
      return Math.min(a, b);
    case 'maximum':
      return Math.max(a, b);
    case 'lessThan':
      return a < b ? 1 : 0;
    case 'greaterThan':
      return a > b ? 1 : 0;
    case 'sign':
      return Math.sign(a);
    case 'compare':
      return Math.abs(a - b) < 1e-6 ? 1 : 0;
    case 'smoothMinimum': {
      const k = Math.max(0.0001, b);
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
      return b * (1 - h) + a * h - k * h * (1 - h);
    }
    case 'smoothMaximum':
      return -mathOp('smoothMinimum', -a, -b);
    case 'round':
      return Math.round(a);
    case 'floor':
      return Math.floor(a);
    case 'ceil':
      return Math.ceil(a);
    case 'truncate':
      return Math.trunc(a);
    case 'fraction':
      return a - Math.floor(a);
    case 'modulo':
      return b === 0 ? 0 : ((a % b) + b) % b;
    case 'wrap':
      return b === 0 ? a : ((a % b) + b) % b;
    case 'snap':
      return b === 0 ? a : Math.round(a / b) * b;
    case 'pingPong': {
      if (b === 0) return 0;
      const t = Math.abs(a) % (2 * b);
      return t > b ? 2 * b - t : t;
    }
    case 'sine':
      return Math.sin(a);
    case 'cosine':
      return Math.cos(a);
    case 'tangent':
      return Math.tan(a);
    case 'arcsine':
      return Math.asin(Math.max(-1, Math.min(1, a)));
    case 'arccosine':
      return Math.acos(Math.max(-1, Math.min(1, a)));
    case 'arctangent':
      return Math.atan(a);
    case 'arctan2':
      return Math.atan2(a, b);
    case 'sinh':
      return Math.sinh(a);
    case 'cosh':
      return Math.cosh(a);
    case 'tanh':
      return Math.tanh(a);
    case 'radians':
      return (a * Math.PI) / 180;
    case 'degrees':
      return (a * 180) / Math.PI;
    default:
      return a + b;
  }
}
