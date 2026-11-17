const optionCollator = new Intl.Collator('en-GB', {
  sensitivity: 'base',
  numeric: true,
});

export function sortOptions<T>(options: Iterable<T>, label: (option: T) => string): T[] {
  return Array.from(options).sort((a, b) => optionCollator.compare(label(a), label(b)));
}
