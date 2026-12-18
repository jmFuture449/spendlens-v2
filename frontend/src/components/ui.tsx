// Small building blocks from the SpendLens design system, rebuilt in TypeScript.
// Same names, same CSS classes (styles/components.css), so the app looks like the canvas.
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { isHosted } from '../api'
import { texts } from '../texts'

type ButtonVariant = 'primary' | 'secondary' | 'link' | 'danger' | 'danger-solid' | 'inverse'

export function Button({
  variant = 'primary',
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const classes = ['sl-btn', `sl-btn-${variant}`, className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...rest} />
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="sl-header">
      <div>
        <div className="sl-header-eyebrow sl-eyebrow-text">{texts.eyebrow}</div>
        <h1 className="sl-header-title">{title}</h1>
        <span className="sl-dash" aria-hidden="true" />
      </div>
      {children && <div>{children}</div>}
    </header>
  )
}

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

/** A coloured dot plus the category name; a hollow ring for "Uncategorized" */
export function CategoryTag({ name }: { name?: string | null }) {
  const color = name ? categoryColors[name.trim().toLowerCase()] : undefined
  return (
    <span className="sl-cat">
      <span
        className={color ? 'sl-dot' : 'sl-dot sl-dot-hollow'}
        style={color ? { background: color } : undefined}
        aria-hidden="true"
      />
      {name || 'Uncategorized'}
    </span>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  options?: { value: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
}

/** A label, an input (or a select when `options` are given), and an error or hint below */
export function Field({ label, error, hint, options, value, onValueChange, className, ...rest }: FieldProps) {
  const id = useId()
  const messageId = error || hint ? `${id}-msg` : undefined
  const common = {
    id,
    className: 'sl-field-control',
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': messageId,
  }
  return (
    <div className={['sl-field', error && 'sl-field-invalid', className].filter(Boolean).join(' ')}>
      <label className="sl-field-label" htmlFor={id}>
        {label}
      </label>
      {options ? (
        <select {...common} disabled={rest.disabled} onChange={(e) => onValueChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input type="text" {...rest} {...common} onChange={(e) => onValueChange(e.target.value)} />
      )}
      {error ? (
        <div id={messageId} className="sl-field-error">
          {error}
        </div>
      ) : (
        hint && (
          <div id={messageId} className="sl-field-hint">
            {hint}
          </div>
        )
      )}
    </div>
  )
}

/** Shown when the backend can't be reached (designed in the "Server not reachable" state) */
export function OfflineNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className="offline">
      <h2>{isHosted ? texts.offline.hostedTitle : texts.offline.title}</h2>
      {isHosted ? (
        <p>{texts.offline.hostedText}</p>
      ) : (
        <p>
          {texts.offline.before}
          <code>npm run backend</code>
          {texts.offline.after}
        </p>
      )}
      <div>
        <Button variant="secondary" onClick={onRetry}>
          {texts.offline.retry}
        </Button>
      </div>
    </section>
  )
}
