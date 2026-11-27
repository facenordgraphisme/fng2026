'use client'

import { useActionState } from 'react'
import { sendContactEmail } from '@/app/actions/contact'

const initialState = {
  success: false,
  error: '',
  message: '',
}

// Libellés et champs en Plus Jakarta Sans : une police de texte, nette à toutes les tailles.
const labelClass = 'mb-2 block font-[family-name:var(--font-jakarta)] text-base font-semibold text-ink transition-colors group-focus-within:text-accent'
// Un champ encadré, bien lisible, dont le bord s'allume quand on écrit.
const fieldClass =
  'w-full rounded-xl border border-ink/25 bg-[#f2f9f9] px-4 py-3 font-[family-name:var(--font-jakarta)] text-[1.05rem] leading-relaxed text-ink placeholder-ink/40 transition-colors focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-50'

export default function ContactForm() {
  const [state, formAction, isPending] = useActionState(sendContactEmail, initialState)

  if (state.success) {
    return (
      <div role="status" className="flex flex-col gap-4 py-10">
        <p className="fn-display text-5xl text-accent">Message envoyé !</p>
        <p className="text-lg leading-relaxed text-soft">{state.message} Nous vous répondrons dans les plus brefs délais.</p>
      </div>
    )
  }

  return (
    <form className="flex flex-col gap-6" action={formAction}>
      {state.error && (
        <div role="alert" className="rounded-xl border border-red-600/40 bg-red-500/10 p-4 text-red-800">
          {state.error}
        </div>
      )}
      <div className="group">
        <label htmlFor="name" className={labelClass}>Nom / Entreprise</label>
        <input type="text" id="name" name="name" autoComplete="name" disabled={isPending} className={fieldClass} required />
      </div>
      <div className="group">
        <label htmlFor="email" className={labelClass}>Email</label>
        <input type="email" id="email" name="email" autoComplete="email" disabled={isPending} className={fieldClass} required />
      </div>
      <div className="group">
        <label htmlFor="message" className={labelClass}>Message</label>
        <textarea id="message" name="message" rows={5} disabled={isPending} className={`${fieldClass} resize-none`} required></textarea>
      </div>
      <button type="submit" disabled={isPending} className="fn-btn mt-2 w-full disabled:opacity-50">
        {isPending ? 'Envoi en cours...' : 'Envoyer le message'}
        <span aria-hidden="true">→</span>
      </button>
    </form>
  )
}
