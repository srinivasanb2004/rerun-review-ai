import { RotateCcw, Check, ShieldCheck, CircleHelp, Plus } from 'lucide-react'

export function ReviewHeader({onHelp, onNew}: {onHelp: () => void; onNew: () => void}) {
  return (
    <header>
        <div className="wrap between">
          <div className="brand">
            <span className="logo">
              <RotateCcw />
              <Check />
            </span>
            Rerun Review <b>AI</b>
          </div>
          <div className="actions">
            <span className="local">
              <ShieldCheck />
              On this device
            </span>
            <button className="plain how" aria-label="How it works" onClick={onHelp}>
              <CircleHelp />
              <span>How it works</span>
            </button>
            <button className="primary" onClick={onNew}>
              <Plus />
              New review
            </button>
          </div>
        </div>
      </header>
  )
}