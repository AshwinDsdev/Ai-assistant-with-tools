const ALLOWED_PATTERN = /^[-+*/().0-9\s]+$/;

function stripSpaces(input: string): string {
  return input.replace(/\s+/g, "");
}

export function evaluateArithmetic(rawInput: string): number {
  const input = stripSpaces(rawInput);
  if (input.length === 0) {
    throw new Error("Expression is empty.");
  }
  if (!ALLOWED_PATTERN.test(input)) {
    throw new Error("Expression contains unsupported characters.");
  }

  let index = 0;

  const peek = (): string | undefined => input[index];
  const consume = (expected: string) => {
    const ch = peek();
    if (ch !== expected) {
      throw new Error("Invalid expression.");
    }
    index += 1;
  };

  const parseNumber = (): number => {
    const start = index;
    while (index < input.length && /[0-9.]/.test(input[index] ?? "")) {
      index += 1;
    }
    const token = input.slice(start, index);
    if (token.length === 0 || token === ".") {
      throw new Error("Invalid number.");
    }
    const value = Number(token);
    if (!Number.isFinite(value)) {
      throw new Error("Invalid number.");
    }
    return value;
  };

  const parseFactor = (): number => {
    const ch = peek();
    if (ch === "-") {
      index += 1;
      return -parseFactor();
    }
    if (ch === "+") {
      index += 1;
      return parseFactor();
    }
    if (ch === "(") {
      consume("(");
      const value = parseExpression();
      if (peek() !== ")") {
        throw new Error("Missing closing parenthesis.");
      }
      consume(")");
      return value;
    }
    return parseNumber();
  };

  const parseTerm = (): number => {
    let value = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = peek();
      index += 1;
      const right = parseFactor();
      if (op === "*") {
        value *= right;
        continue;
      }
      if (right === 0) {
        throw new Error("Division by zero.");
      }
      value /= right;
    }
    return value;
  };

  const parseExpression = (): number => {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = peek();
      index += 1;
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };

  const result = parseExpression();
  if (index !== input.length) {
    throw new Error("Unexpected trailing characters.");
  }
  return result;
}
