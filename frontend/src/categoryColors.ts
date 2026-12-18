// Each category keeps one colour on every screen (design system README).
const categoryColors: Record<string, string> = {
  rent: 'var(--cat-rent)',
  transport: 'var(--cat-transport)',
  groceries: 'var(--cat-groceries)',
  'eating out': 'var(--cat-eating-out)',
  leisure: 'var(--cat-leisure)',
  health: 'var(--cat-health)',
  other: 'var(--cat-other)',
  clothing: 'var(--cat-clothing)',
  drugstore: 'var(--cat-drugstore)',
  utilities: 'var(--cat-utilities)',
  insurance: 'var(--cat-insurance)',
  'phone & internet': 'var(--cat-phone-internet)',
  'savings & investments': 'var(--cat-savings-investments)',
}

/** The colour of a category, or undefined for "Uncategorized" and unknown names */
export function categoryColor(name?: string | null): string | undefined {
  return name ? categoryColors[name.trim().toLowerCase()] : undefined
}
