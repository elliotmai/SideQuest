import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// A bottom sheet on phones, a centred panel on wider screens. Built on
// <dialog> so focus, Escape and the backdrop come from the browser.
export default function Sheet({ open, onClose, title, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      aria-label={title}
    >
      {open && (
        <div className="sheet-body">
          <div className="sheet-head">
            <h2>{title}</h2>
            <button type="button" className="ghost icon-btn" onClick={onClose} aria-label="Close">
              <X size={20} strokeWidth={2.5} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
