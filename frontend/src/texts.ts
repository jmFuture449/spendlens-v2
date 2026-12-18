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
    // The hosted version (phase 8): the server on Render is asleep or down
    hostedTitle: "SpendLens couldn't wake up its server.",
    hostedText: 'The demo server sleeps when nobody uses it and sometimes needs a little longer. Try again in a moment.',
  },
  // Shown before the app, in the hosted version only (phase 8)
  gate: {
    wakingTitle: 'Waking up the server…',
    wakingText: 'The demo server sleeps when nobody uses it. Waking up can take up to a minute.',
    passwordTitle: 'This demo is protected.',
    passwordText: 'Enter the password you were given. It is kept until you close this browser tab.',
    passwordLabel: 'Password',
    passwordWrong: 'That password is not right. Check it and try again.',
    passwordEmpty: 'Enter the password.',
    open: 'Open SpendLens',
    checking: 'Checking…',
  },
  somethingWrong: 'Something went wrong. Try again in a moment.',
  monthPicker: {
    title: 'Choose a month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    allMonths: 'All months',
    allOfYear: (year: string) => `All of ${year}`,
    noExpenses: ', no expenses',
    shortMonths: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  summary: {
    month: 'Month',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    loading: (month: string) => `Loading ${month}…`,
    loadingStart: 'Loading your latest month…',
    spentIn: (monthName: string) => `Spent in ${monthName}`,
    expenses: (n: number) => (n === 1 ? '1 expense' : `${n} expenses`),
    overBudget: 'Over budget',
    overOf: (over: number, withBudget: number) => `${over} of ${withBudget}`,
    allWithin: 'All within budget',
    noBudgets: 'No budgets set yet',
    uncategorized: 'Uncategorized',
    uncategorizedNote: (n: number) => `${n === 1 ? '1 expense' : `${n} expenses`}, not in any budget`,
    allCategorized: 'Every expense has a category',
    emptyTitle: (monthName: string) => `No expenses in ${monthName} yet.`,
    emptyText: (monthName: string) =>
      `Your budgets carry over from earlier months. Add an expense or import a statement to see where ${monthName} stands.`,
    addExpense: 'Add an expense →',
    importStatement: 'Import a statement →',
    budgetsTitle: 'Budgets by category',
    budgetsHint: 'Enter saves, Escape cancels.',
    editBudgets: 'Edit budgets',
    saveBudgets: 'Save budgets',
    cancel: 'Cancel',
    budgetsSaved: 'Budgets saved.',
    budgetsNotSaved: (n: number) => `${n === 1 ? '1 budget was' : `${n} budgets were`} not saved. Try again.`,
    unsavedQuestion: 'You have budget changes that are not saved. Leave without saving them?',
    colCategory: 'Category',
    colBar: 'Spent against budget',
    colSpent: 'Spent',
    colBudget: 'Budget (€)',
    colStatus: 'Status',
    budgetFor: (name: string) => `Budget for ${name}`,
    noBudget: 'No budget',
    noBudgetSet: 'No budget set',
    notInBudget: 'Not in any budget',
    left: (amount: string) => `${amount} left`,
    overBy: (amount: string) => `Over by ${amount}`,
    spent: 'spent',
    total: 'Total',
    totalSpent: 'Total spent',
    saving: 'Saving…',
    notSaved: 'Not saved',
    budgetInvalid: 'Use a euro amount like 350,00',
    budgetZero: 'Enter an amount above 0, like 350,00',
    budgetFootnote: 'A budget applies from this month on, until you change it. Spending exactly the budget is not over.',
  },
  expenses: {
    addTitle: 'Add an expense',
    date: 'Date',
    dateHint: 'DD.MM.YYYY',
    description: 'Description',
    descriptionPlaceholder: 'e.g. Supermarkt Frisch',
    category: 'Category',
    noCategory: 'Uncategorized',
    amount: 'Amount (€)',
    amountShort: 'Amount',
    amountAria: 'Amount in euros',
    amountHint: '12,50 or 12.50',
    add: 'Add expense',
    adding: 'Adding…',
    added: (description: string) => `Added: ${description}`,
    listTitle: 'All expenses',
    listMeta: (count: number, total: string, order: string) => `${count === 1 ? '1 expense' : `${count} expenses`} · ${total} · ${order}`,
    listMetaFiltered: (shown: number, all: number, total: string, order: string) =>
      `${shown} of ${all} ${all === 1 ? 'expense' : 'expenses'} · ${total} · ${order}`,
    // Filters and sorting (phase 7, feature 3)
    filterMonth: 'Month',
    filterCategory: 'Category',
    allCategories: 'All categories',
    search: 'Search',
    searchPlaceholder: 'Part of a description',
    sortBy: 'Sort by',
    clearFilters: 'Clear filters',
    noMatchTitle: 'No expenses match these filters.',
    noMatchText: (all: number) => ` to see all ${all} again.`,
    hiddenByFilters: "It's hidden by your filters.",
    savedHidden: (description: string) => `Saved: ${description}. It's hidden by your filters.`,
    /** How the list is ordered, as shown after the totals ("amount, highest first") */
    order: {
      'date-desc': 'newest first',
      'date-asc': 'oldest first',
      'amount-desc': 'amount, highest first',
      'amount-asc': 'amount, lowest first',
      'description-asc': 'description, A–Z',
      'description-desc': 'description, Z–A',
      'category-asc': 'category, A–Z',
      'category-desc': 'category, Z–A',
    } as Record<string, string>,
    actions: 'Actions',
    edit: 'Edit',
    editing: 'Editing',
    editLabel: (description: string) => `Edit ${description}`,
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    delete: 'Delete',
    deleteLabel: (description: string) => `Delete ${description}`,
    deleteQuestion: 'Delete this expense?',
    keep: 'Keep',
    deleted: (description: string) => `Deleted: ${description}`,
    loading: 'Loading expenses…',
    emptyTitle: 'No expenses yet.',
    emptyText: 'Add your first expense with the form above, or import a bank statement saved as a CSV file.',
    importStatement: 'Import a statement →',
    errors: {
      dateFormat: 'Use the format DD.MM.YYYY, e.g. 03.11.2026',
      dateNoSuchDay: "This day doesn't exist. Use a real date, e.g. 30.11.2026",
      description: 'Enter a description',
      amountMissing: 'Enter an amount, like 12,50',
      amountInvalid: 'Enter an amount above 0, like 12,50',
    },
  },
  import: {
    chooseTitle: 'Choose a file',
    dropTitle: 'Drop a CSV file here, or choose one',
    dropHint: 'Our CSV format (date, amount, description, category) or an ING export as it is',
    selected: (name: string) => `Selected: ${name}`,
    needsTitle: 'What the file needs',
    needs: [
      ['Dates as ', '03.11.2026', ' or ', '2026-11-03'],
      ['Amounts as ', '12,50', ' or ', '12.50', ', without a minus sign'],
      ['Category is optional. Empty rows show as Uncategorized.'],
      ['Rows you imported before are skipped, so a file can be imported again safely.'],
      ['An ING export can be uploaded as it is: minus amounts become expenses, income is skipped, and the account details at the top are not saved.'],
    ],
    header: 'date,amount,description,category',
    resultTitle: 'Result',
    // The heading of a finished import says what happened, so a fast import is still noticed
    outcome: (imported: number, rejected: number, skipped: number, income: number) => {
      const expenses = (n: number) => (n === 1 ? '1 expense' : `${n} expenses`)
      const rows = (n: number) => (n === 1 ? '1 row needs' : `${n} rows need`)
      if (imported > 0 && rejected > 0) return `${imported} imported, ${rows(rejected)} fixing.`
      if (imported > 0) return `${expenses(imported)} imported.`
      if (rejected > 0) return `Nothing imported, ${rows(rejected)} fixing.`
      if (skipped > 0) return 'Nothing new: all rows were imported before.'
      if (income > 0) return 'Nothing imported: the file only has income, no expenses.'
      return 'Nothing imported.'
    },
    waiting: 'Choose a CSV file. The result shows here: what was saved, and which rows need fixing.',
    importing: (name: string) => `Importing ${name}…`,
    rowsRead: (name: string, n: number) => `${name} · ${n === 1 ? '1 row' : `${n} rows`} read`,
    imported: 'imported',
    rejected: 'rejected',
    skipped: 'skipped, already imported',
    rejectedTitle: 'Rejected rows: nothing was saved for these',
    skippedTitle: 'Skipped rows: already in SpendLens',
    income: 'skipped, income',
    incomeTitle: 'Skipped rows: income and refunds (SpendLens tracks expenses only)',
    row: (n: string) => `Row ${n}`,
    // One line about the automatic categories of the new expenses (earlier choices, then the AI)
    aiLine: (categorized: number, uncategorized: number, status: string) => {
      const expenses = (n: number) => (n === 1 ? '1 new expense' : `${n} new expenses`)
      const stay = (n: number) => (n === 1 ? '1 stays' : `${n} stay`)
      const total = categorized + uncategorized
      const fromEarlier = categorized > 0 ? `${categorized} got the category of earlier expenses; ` : ''
      if (status === 'no_key') return `Automatic categories are off (no AI key set): ${fromEarlier}${stay(uncategorized)} Uncategorized.`
      if (status === 'failed') return `The AI couldn't be reached: ${fromEarlier}${stay(uncategorized)} Uncategorized. You can set them on the Expenses screen.`
      if (uncategorized === 0) return `Categories set automatically for ${categorized === 1 ? 'the new expense' : `all ${expenses(categorized)}`}. You can change any of them on the Expenses screen.`
      return `Categories set automatically for ${categorized} of ${expenses(total)}; ${stay(uncategorized)} Uncategorized. You can set or change them on the Expenses screen.`
    },
    fixHint: 'Fix the rejected rows in the file and import it again. The rows saved now will be recognised and skipped.',
    seeExpenses: 'See expenses →',
    another: 'Import another file',
    failedTitle: "This file couldn't be imported.",
    nothingSaved: (name: string) => `${name} · nothing was saved`,
    headerProblem: 'The first line must be the header: ',
    headerHelp: 'Add the header line at the top of the file and choose it again. An ING export works as it is, without changes.',
    otherHelp: 'Check the file, then choose it again.',
    chooseAnother: 'Choose another file',
    noRowsTitle: 'This file has no expenses in it.',
    noRowsText: 'The header line is there, but there are no rows below it.',
    noRowsHelp: 'Check that you exported the right month from your bank, then choose the file again. Nothing is wrong with SpendLens or the file format.',
  },
}

export type ScreenId = keyof typeof texts.screens
export const screenOrder: ScreenId[] = ['summary', 'expenses', 'import']
