'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Store Settings save control. Below md it is a full-width bar after the last field, in the page flow, so it never rests on a field
 * (its right padding keeps the button clear of the floating assistant button);
 * from md up it renders inline where the page places it.
 * Pass `button` to use the repo's own raised-pill save button (e.g. a form submit Pill).
 */
export function StoreSettingsSaveBar({
  onSave,
  isSaving,
  status,
  label = 'Save Settings',
  button,
  className,
}: {
  onSave?: () => void
  isSaving: boolean
  status?: string | null
  label?: string
  button?: ReactNode
  className?: string
}) {
  const control = button ?? (
    <Button onClick={onSave} disabled={isSaving} className="h-10 rounded-full px-5 text-sm" type="button">
      {isSaving ? 'Saving...' : label}
    </Button>
  )

  return (
    <>
      <div className={cn('hidden md:flex md:items-center md:gap-3', className)}>
        {status ? <span className="text-xs text-muted-foreground">{status}</span> : null}
        {control}
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-border bg-background/95 py-3 pl-4 pr-[4.5rem] pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden">
        {status ? <span className="mr-auto truncate text-xs text-muted-foreground">{status}</span> : null}
        {control}
      </div>
    </>
  )
}
