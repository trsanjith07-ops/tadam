import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { Logo } from '../../components/Logo'
import { Field, focusFirstProblem, Notice } from '../../components/ui'
import { remember, staff, useMe, type Me } from '../../lib/staff'

export function Login() {
  const [v, setV] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const client = useQueryClient()
  const go = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/staff'
  const me = useMe()
  const login = useMutation({ mutationFn: () => staff<Me>('POST', '/login', v), onSuccess: (d) => { client.removeQueries({ queryKey: ['staff'] }); client.setQueryData(['me'], remember(d)); go(from, { replace: true }) } })
  if (me.data && !login.isSuccess) return <Navigate to={from} replace />
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const bad: Record<string, string> = { ...(!v.email.includes('@') && { email: 'Enter your email.' }), ...(!v.password && { password: 'Enter your password.' }) }
    setErrors(bad)
    if (Object.keys(bad).length) focusFirstProblem(form.current); else login.mutate()
  }
  const bind = (k: 'email' | 'password') => ({ value: v[k], onChange: (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setErrors(({ [k]: _, ...r }) => r) } })
  return (
    <main className="grid min-h-dvh place-items-center bg-forest px-4 py-10">
      <title>Staff login | Tadam</title>
      <div className="w-full max-w-md">
        <div className="on-dark mb-7"><Link to="/" aria-label="Tadam, home page"><Logo on="green" className="h-11 w-auto" /></Link></div>
        <form ref={form} onSubmit={submit} noValidate className="grid gap-5 rounded-panel bg-white p-6 md:p-8">
          <h1 className="text-[32px] leading-tight font-light">Staff login</h1>
          <Field label="Email" error={errors.email}>{(p) => <input {...p} {...bind('email')} type="email" autoComplete="username" className="field" />}</Field>
          <Field label="Password" error={errors.password}>{(p) => <input {...p} {...bind('password')} type="password" autoComplete="current-password" className="field" />}</Field>
          {login.isError && <Notice>{login.error.message}</Notice>}
          <button className="btn" disabled={login.isPending}>Log in</button>
          <p className="text-base text-muted">The demo users are in the README of this project.</p>
        </form>
      </div>
    </main>
  )
}
