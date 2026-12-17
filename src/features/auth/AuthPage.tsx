import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useSearchParams } from 'react-router'
import { z } from '../../lib/validation'
import { PageState } from '../../components/ui'
import { backend } from '../../lib/amplify'
import { accountDestination, useAuthSession } from './session'
import '@fontsource-variable/inter'
import './auth.css'

const credentials = z.object({
  email: z.email({ error: 'Enter a valid email address.' }).max(254),
  password: z.string().min(1, 'Enter your password.').max(128),
})

const signupDetails = credentials.extend({
  name: z.string().trim().min(1, 'Enter your display name.').max(80),
  password: z.string().min(8, 'Use at least 8 characters.').max(128),
})

const modeCopy = {
  'sign-in': {
    title: 'Welcome back',
    description: 'Sign in to manage your events and tickets.',
    sloganStart: 'Your seat',
    sloganAccent: 'awaits.',
  },
  'sign-up': {
    title: 'Create your account',
    description: 'Join SeatRelay to host events and book seats.',
    sloganStart: 'It starts with',
    sloganAccent: 'a seat.',
  },
}

function authMessage(error: { status?: number; code?: string }, signup: boolean) {
  if (error.status === 0 || (error.status ?? 0) >= 500) return 'We couldn’t reach the account service. Try again in a moment.'
  if (error.status === 429) return 'Too many attempts. Give it a minute and try again.'
  if (error.code === 'INVALID_EMAIL_OR_PASSWORD') return 'The email or password is incorrect.'
  return signup ? 'We couldn’t create the account. Review your details and try again.' : 'We couldn’t sign you in. Try again.'
}

export function AuthPage({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const session = useAuthSession()
  const [params] = useSearchParams()
  const next = accountDestination(params.get('next') ?? '/attendee')
  const { title, description, sloganStart, sloganAccent } = modeCopy[mode]
  const signup = mode === 'sign-up'

  const recovery=!signup && params.has('recover')
  const token=params.get('token')
  if (!recovery && session.data?.user) return <Navigate replace to={next} />

  return (
    <div className="auth-shell">
      <aside className="auth-ticket" aria-hidden="true">
        <div className="auth-ticket-top">
          <div className="auth-ripple" />
          <div className="auth-glints"><b /><b /><b /></div>
          <div className="auth-slogan">
            {sloganStart} <em>{sloganAccent}</em>
          </div>
          <div className="auth-picture">
            <img src="/seat-ticket.png" width={768} height={768} alt="" decoding="async" />
          </div>
        </div>
        <div className="auth-stub">
          <div className="auth-stub-admission">
            <small>ADMISSION</small>
            <strong>Admit one</strong>
          </div>
          <div>
            <small>ROW</small>
            <strong>B</strong>
          </div>
          <div>
            <small>SEAT</small>
            <strong>12</strong>
          </div>
          <i className="auth-code" />
        </div>
      </aside>

      <section className="auth-form-col" aria-labelledby="auth-heading">
        <div className={`auth-formbox${signup ? ' is-register' : ''}`}>
          <h1 className="auth-heading" id="auth-heading">{recovery ? 'Reset password' : title}</h1>
          <p className="auth-subtitle">{recovery ? token ? 'Choose a new password.' : 'Request a secure link by email.' : description}</p>
          {backend
            ? recovery ? <Recovery key={token} token={token}/> : <AuthForm key={mode} mode={mode} next={next} confirmed={params.get('confirmed') === '1'} />
            : (
              <div className="auth-unavailable">
                <PageState kind="error" title="Account services are unavailable">
                  Start SeatRelay with the Amplify backend to use this form.
                </PageState>
              </div>
            )}
        </div>
      </section>
    </div>
  )
}

type AuthInput = { email: string; password: string; name?: string }

function AuthForm({ mode, next, confirmed }: {
  mode: 'sign-in' | 'sign-up'
  next: string
  confirmed: boolean
}) {
  const signup = mode === 'sign-up'
  const nextQuery = `?next=${encodeURIComponent(next)}`
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const { register, handleSubmit, resetField, formState: { errors, isSubmitting } } = useForm<AuthInput>({
    resolver: zodResolver(signup ? signupDetails : credentials),
    shouldFocusError: true,
  })

  async function submit(values: AuthInput) {
    if (!backend) return
    setFailure('')
    const email = values.email.trim()
    const callbackURL = new URL('/sign-in', window.location.origin)
    callbackURL.searchParams.set('confirmed', '1')
    callbackURL.searchParams.set('next', next)
    const response = signup
      ? await backend.auth.signUp.email({
        email, name: values.name, password: values.password, callbackURL: callbackURL.toString(),
      })
      : await backend.auth.signIn.email({ email, password: values.password })
    if (response.error?.code === 'EMAIL_NOT_VERIFIED') {
      const resend = await backend.auth.resendVerificationEmail({ email, callbackURL: callbackURL.toString() })
      setFailure(resend.error
        ? 'Verify your email before signing in. Check for an earlier verification email or try again in a minute.'
        : 'Verify your email before signing in. Check your inbox for the verification link.')
    } else if (response.error) {
      setFailure(authMessage(response.error, signup))
    } else if (signup) {
      resetField('password')
      setShowPassword(false)
      setSubmitted(true)
    }
  }

  if (submitted) {
    return (
      <div className="auth-status-card" role="status">
        <h2>Check your email</h2>
        <p>Follow the verification link to finish creating your account.</p>
        {import.meta.env.DEV && <p>For local development, read the message in Mailpit.</p>}
        <Link to={`/sign-in${nextQuery}`} className="auth-submit">
          Go to sign in <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    )
  }

  return (
    <>
      <form className="auth-form" noValidate onSubmit={handleSubmit(submit)}>
        {confirmed && <p role="status" className="auth-banner">Continue with your verified email address.</p>}
        {signup && (
          <div className="auth-field">
            <label htmlFor="auth-name">Display name</label>
            <div className={`auth-control${errors.name ? ' is-bad' : ''}`}>
              <User size={20} strokeWidth={1.8} className="auth-control-icon" aria-hidden="true" />
              <input
                id="auth-name"
                type="text"
                placeholder="Your name"
                autoComplete="name"
                maxLength={80}
                {...register('name')}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'auth-name-error' : undefined}
              />
            </div>
            {errors.name && <p className="auth-error" id="auth-name-error" role="alert">{errors.name.message}</p>}
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="auth-email">Email address</label>
          <div className={`auth-control${errors.email ? ' is-bad' : ''}`}>
            <Mail size={20} strokeWidth={1.8} className="auth-control-icon" aria-hidden="true" />
            <input
              id="auth-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
              {...register('email', { setValueAs: (value: string) => value.trim() })}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'auth-email-error' : undefined}
            />
          </div>
          {errors.email && <p className="auth-error" id="auth-email-error" role="alert">{errors.email.message}</p>}
        </div>
        <div className="auth-field">
          <label htmlFor="auth-password">Password</label>
          <div className={`auth-control${errors.password ? ' is-bad' : ''}`}>
            <Lock size={20} strokeWidth={1.8} className="auth-control-icon" aria-hidden="true" />
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              placeholder={signup ? 'Create a password' : 'Enter your password'}
              maxLength={128}
              autoComplete={signup ? 'new-password' : 'current-password'}
              {...register('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'auth-password-error' : undefined}
            />
            <button
              type="button"
              className="auth-reveal"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword
                ? <EyeOff size={20} strokeWidth={1.8} aria-hidden="true" />
                : <Eye size={20} strokeWidth={1.8} aria-hidden="true" />}
            </button>
          </div>
          {errors.password && <p className="auth-error" id="auth-password-error" role="alert">{errors.password.message}</p>}
        </div>
        {failure && <p className="auth-error auth-server-error" role="alert">{failure}</p>}
        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          <span>{isSubmitting ? 'Working…' : signup ? 'Create account' : 'Sign in'}</span>
          <ArrowRight size={20} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </form>
      {!signup && <p className="auth-switch"><Link to="/sign-in?recover=1">Forgot password?</Link></p>}
      <p className="auth-switch">
        {signup ? 'Already have an account?' : 'New to SeatRelay?'}{' '}
        <Link to={`/${signup ? 'sign-in' : 'sign-up'}${nextQuery}`}>
          {signup ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </>
  )
}

function Recovery({token}:{token:string|null}) {
  const [state,setState]=useState<'idle'|'sending'|'done'|'failed'>('idle')
  return <>
    {state==='done' ? <p role="status">{token?'Password updated. Sign in with your new password.':'If that account exists, check your email for a reset link.'}</p> :
      <form className="auth-form" onSubmit={async e=>{
        e.preventDefault()
        if(!backend || state==='sending') return
        const value=String(new FormData(e.currentTarget).get('value'))
        setState('sending')
        try {
          const response=token
            ? await backend.auth.resetPassword({token,newPassword:value})
            : await backend.auth.requestPasswordReset({email:value.trim(),redirectTo:new URL('/sign-in?recover=1',location.origin).href})
          if(response.error) throw response.error
          if(token) history.replaceState(history.state,'','/sign-in')
          setState('done')
        } catch { setState('failed') }
      }}>
        <label htmlFor="recovery-value">{token?'New password':'Email address'}</label>
        <div className="auth-control"><input id="recovery-value" type={token?'password':'email'} autoComplete={token?'new-password':'email'} name="value" required minLength={token?8:undefined} maxLength={token?128:254}/></div>
        {state==='failed' && <p role="alert">Reset failed. Please request another link or try again later.</p>}
        <button className="auth-submit" disabled={state==='sending'}>{token?'Update password':'Send reset link'}</button>
      </form>}
    <p className="auth-switch"><Link replace to="/sign-in">Back to sign in</Link></p>
  </>
}
