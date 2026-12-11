// All text people see in the shell, in one place.
// When the German version comes (an idea for later in PLAN.md), it can be a second object like this.
// Screen-specific text is added here as each screen is built.

export const texts = {
  appName: 'SpendLens',
  eyebrow: 'Your personal budget planner',
  menu: 'Menu',
  closeMenu: 'Close',
  mainNav: 'Main',
  screens: {
    summary: { nav: 'Summary', title: 'Your month at a glance.' },
    expenses: { nav: 'Expenses', title: 'Every expense.' },
    import: { nav: 'Import', title: 'Import a statement.' },
  },
  offline: {
    title: "SpendLens can't reach its server.",
    before: "Your data is safe. The backend isn't running, or not on port 8001. Start it with ",
    after: ', then try again.',
    retry: 'Try again',
  },
  comingNext: 'This screen is built in the next step.',
}

export type ScreenId = keyof typeof texts.screens
export const screenOrder: ScreenId[] = ['summary', 'expenses', 'import']
