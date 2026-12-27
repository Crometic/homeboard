// 수량은 '8개', '1/4포기', '1.5kg'처럼 자유롭게 적는다. 숫자로 시작하고 단위가 같을 때만 계산한다.
function parse(text) {
  const match = /^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*(\D*)$/.exec(String(text ?? '').trim());
  if (!match || Number(match[2]) === 0) return null;
  const top = Number(match[1]);
  const bottom = Number(match[2] ?? 1);
  return { top, bottom, value: top / bottom, unit: match[3].trim() };
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// 남은 수량. 다 썼으면 '', 계산할 수 없으면 null.
export function subtractQty(from, used) {
  const a = parse(from);
  const b = parse(used);
  if (!a || !b || a.unit !== b.unit || !b.value) return null;
  const left = a.value - b.value;
  if (left < 1e-9) return '';
  if (Number.isInteger(a.top) && Number.isInteger(b.top)) {
    const top = a.top * b.bottom - b.top * a.bottom;
    const bottom = a.bottom * b.bottom;
    const by = gcd(top, bottom);
    return by === bottom ? `${top / by}${a.unit}` : `${top / by}/${bottom / by}${a.unit}`;
  }
  return `${Math.round(left * 100) / 100}${a.unit}`;
}
