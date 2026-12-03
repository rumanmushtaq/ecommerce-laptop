'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion } from 'motion/react'
import { RotateCcw, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useForm, type Path } from 'react-hook-form'
import { z } from 'zod'
import { FormAlert, SubmitButton, TextField } from '@/components/account/fields'
import { EASE } from '@/components/ui/primitives'
import { SelectField, TextAreaField } from '@/features/checkout/fields'
import { Thumb } from '@/features/orders/ui'
import { friendlyMessage, isApiError } from '@/lib/api'
import { formatPhone } from '@/lib/session'
import { RETURN_WINDOW_DAYS, returnRequestSchema, type TrackingView } from '@/shared'
import { useRequestReturn } from './api'

/**
 * The shared return schema, with every returnable item listed (quantity 0 = keep it): the zero rows are dropped
 * before the shared rules run, so "Choose at least one item" still comes from returnRequestSchema.
 */
const returnFormSchema = returnRequestSchema.extend({
  items: z
    .array(z.object({ orderItemId: z.string().min(1), quantity: z.number().int().min(0).max(9) }))
    .transform((items) => items.filter((i) => i.quantity > 0))
    .pipe(returnRequestSchema.shape.items),
})
type In = z.input<typeof returnFormSchema>
type Out = z.output<typeof returnFormSchema>

interface Props {
  open: boolean
  view: TrackingView
  /** The phone the order was tracked with; when unknown (signed-in view) the shopper confirms it in the dialog */
  phone: string | null
  defaultPhone?: string
  onClose: () => void
  onDone: () => void
}

export function ReturnDialog(props: Props) {
  return <AnimatePresence>{props.open && <ReturnDialogBody {...props} />}</AnimatePresence>
}

function ReturnDialogBody({ view, phone, defaultPhone, onClose, onDone }: Props) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const request = useRequestReturn()
  const returnable = view.items.filter((i) => i.returnableQuantity > 0)

  const { control, handleSubmit, setError, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(returnFormSchema),
    defaultValues: {
      number: view.number,
      phone: phone ?? (defaultPhone ? formatPhone(defaultPhone) : ''),
      reason: '',
      // One item bought once: pre-select it
      items: returnable.map((i) => ({ orderItemId: i.id, quantity: returnable.length === 1 && i.returnableQuantity === 1 ? 1 : 0 })),
    },
    shouldFocusError: true,
  })

  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  // Focus into the dialog, keep Tab inside it, Escape closes, and focus goes back where it was (once, on open)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const first = panel.current?.querySelector<HTMLElement>('select, textarea, input, button')
    first?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab' || !panel.current) return
      const nodes = [...panel.current.querySelectorAll<HTMLElement>('button, select, textarea, input, a[href]')].filter((n) => !n.hasAttribute('disabled'))
      if (!nodes.length) return
      const [a, z] = [nodes[0], nodes[nodes.length - 1]]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])

  const onSubmit = handleSubmit(async (values) => {
    try {
      await request.mutateAsync(values)
      onDone()
    } catch (e) {
      // The API numbers items by the rows it received; map them back to this form's rows
      const fields: Record<string, string> = {}
      if (isApiError(e)) {
        for (const [key, message] of Object.entries(e.fields ?? {})) {
          const m = /^items\.(\d+)\.quantity$/.exec(key)
          const sent = m ? values.items[Number(m[1])] : undefined
          const row = sent ? returnable.findIndex((r) => r.id === sent.orderItemId) : -1
          fields[row >= 0 ? `items.${row}.quantity` : key] = message
        }
      }
      if (isApiError(e) && e.code === 'RETURN_OPEN') {
        setError('root.server', { type: 'server', message: 'You already have an open return for this item. We will be in touch about it soon, so there is no need to ask again.' })
        return
      }
      if (isApiError(e) && e.status === 404) {
        if (!phone) setError('phone', { type: 'server', message: "That mobile number doesn't match this order." }, { shouldFocus: true })
        else setError('root.server', { type: 'server', message: "We couldn't find this order any more. Please check the order number and phone." })
        return
      }
      const known = ['reason', 'phone', ...returnable.map((_, i) => `items.${i}.quantity`)]
      let placed = false
      for (const [key, message] of Object.entries(fields)) {
        if (!known.includes(key)) continue
        setError(key as Path<In>, { type: 'server', message }, { shouldFocus: !placed })
        placed = true
      }
      if (placed) return
      const message =
        isApiError(e) && e.code === 'NOT_RETURNABLE' ? `${e.message} Returns are open for ${RETURN_WINDOW_DAYS} days after delivery.` : friendlyMessage(e)
      setError('root.server', { type: 'server', message })
    }
  })

  const itemsError = formState.errors.items?.message ?? formState.errors.items?.root?.message

  return (
    <motion.div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div aria-hidden className="absolute inset-0 bg-ink/75 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="return-dialog"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="relative max-h-[92svh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] border border-fg/10 bg-coal p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow mb-2 flex items-center gap-2">
              <RotateCcw className="h-3.5 w-3.5 text-ember-fg" /> {view.number}
            </p>
            <h2 id={titleId} className="text-[22px] font-medium tracking-tight">
              Request a return
            </h2>
            <p className="mt-1 text-[13.5px] text-mist">Choose what you&apos;re sending back. We&apos;ll call to arrange a free pickup.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-fg/[0.06] hover:text-bone">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Return request">
          <fieldset className="space-y-4">
            <legend className="mb-3 text-[13px] font-medium text-bone/85">Items</legend>
            {returnable.map((item, i) => (
              <div key={item.id} className="flex items-end gap-3 rounded-2xl border border-fg/[0.07] bg-fg/[0.02] p-3" data-testid="return-item">
                <Thumb src={item.image} alt={item.productName} className="mb-0.5 h-14 w-16" />
                <div className="min-w-0 flex-1">
                  <SelectField
                    control={control}
                    name={`items.${i}.quantity`}
                    label={item.productName}
                    hint={`${item.variantName} · up to ${item.returnableQuantity}`}
                    toValue={Number}
                    options={Array.from({ length: item.returnableQuantity + 1 }, (_, q) => ({ value: q, label: q === 0 ? 'Keep it' : `Return ${q}` }))}
                  />
                </div>
              </div>
            ))}
            {itemsError && (
              <p role="alert" className="text-[12.5px] text-danger" data-testid="return-items-error">
                {itemsError}
              </p>
            )}
          </fieldset>
          {!phone && <TextField control={control} name="phone" label="Mobile number on the order" type="tel" inputMode="tel" autoComplete="tel" hint="e.g. 0300 1234567" />}
          <TextAreaField control={control} name="reason" label="What went wrong?" placeholder="The screen has a dead pixel near the top-left corner…" maxLength={1000} rows={4} />
          <FormAlert message={formState.errors.root?.server?.message} testId="return-error" />
          <SubmitButton pending={request.isPending}>{request.isPending ? 'Sending…' : 'Send return request'}</SubmitButton>
          <p className="text-center text-[11.5px] text-mist max-sm:text-xs">Returns are open for {RETURN_WINDOW_DAYS} days after delivery. Refunds go out once we receive the item.</p>
        </form>
      </motion.div>
    </motion.div>
  )
}
