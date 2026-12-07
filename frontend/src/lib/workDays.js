export const WORK_DAY_TYPES = [
  { value: 'FULL_DAY', label: 'Día completo' },
  { value: 'HALF_DAY', label: 'Medio día' },
  { value: 'OVERTIME', label: 'Horas extras' },
  { value: 'PIECE', label: 'Trato' },
];

export const workDayTypeLabel = (value) => WORK_DAY_TYPES.find((t) => t.value === value)?.label ?? value;
