// A short-lived bar above the tab bar, with an optional action (Undo).
export default function Toast({ children, actionLabel, onAction }) {
  return (
    <div className="toast" role="status">
      <span className="toast-text">{children}</span>
      {actionLabel && (
        <button type="button" className="toast-action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}
