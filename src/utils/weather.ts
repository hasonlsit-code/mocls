const compass = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];

export function windDirection(degrees: number | null | undefined) {
  return typeof degrees === 'number' && Number.isFinite(degrees)
    ? compass[((Math.round(degrees / 45) % 8) + 8) % 8]
    : null;
}
