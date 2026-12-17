import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Bell, CheckCircle2, Copy, Info, LogOut, Mail, Monitor, Moon, Palette, Shield, Sun, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { PageState } from '../../components/ui'
import { useThemePreference, type ThemePreference } from '../../components/theme'
import { requireBackend } from '../../lib/amplify'
import { z } from '../../lib/validation'
import { AccountGate } from './AccountGate'
import { profileKey, useProfile } from './profiles'
import type { AccountUser } from './session'
import '@fontsource-variable/inter'
import '../workspaces/settings.css'

const profileSchema = z.object({ display_name: z.string().trim().min(1, 'Enter a display name.').max(80) })

type SettingsTab = 'profile' | 'appearance' | 'notifications' | 'account'

function initialsOf(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'SR')
}

export function AccountSettings() {
  return <AccountGate>{(user) => <ProfileSettings key={user.id} user={user} />}</AccountGate>
}

function ProfileSettings({ user }: { user: AccountUser }) {
  const profile = useProfile(user)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [tab, setTab] = useState<SettingsTab>('profile')
  const [copyMessage, setCopyMessage] = useState('')
  const signOut = useMutation({
    mutationFn: async () => {
      const { error } = await requireBackend().auth.signOut()
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['private'] })
      void navigate('/sign-in', { replace: true })
    },
  })

  return (
    <div className="st-page">
      <div className="st-heading">
        <div>
          <h1>Account settings</h1>
          <p>Manage your SeatRelay profile, appearance, notifications and account access.</p>
        </div>
      </div>

      <div className="st-nav-tabs" role="tablist" aria-label="Personal settings sections">
        <button type="button" role="tab" aria-selected={tab === 'profile'} className={tab === 'profile' ? 'is-selected' : undefined} onClick={() => setTab('profile')}>
          <User size={16} aria-hidden="true" /> My profile
        </button>
        <button type="button" role="tab" aria-selected={tab === 'appearance'} className={tab === 'appearance' ? 'is-selected' : undefined} onClick={() => setTab('appearance')}>
          <Palette size={16} aria-hidden="true" /> Appearance
        </button>
        <button type="button" role="tab" aria-selected={tab === 'notifications'} className={tab === 'notifications' ? 'is-selected' : undefined} onClick={() => setTab('notifications')}>
          <Bell size={16} aria-hidden="true" /> Notifications
        </button>
        <button type="button" role="tab" aria-selected={tab === 'account'} className={tab === 'account' ? 'is-selected' : undefined} onClick={() => setTab('account')}>
          <Shield size={16} aria-hidden="true" /> Account &amp; security
        </button>
      </div>

      {tab === 'profile' && (
        <>
          {profile.isPending ? (
            <PageState kind="loading" title="Loading your profile…" />
          ) : profile.isError ? (
            <PageState
              kind="error"
              title="Couldn’t load your profile"
              action={<button className="button button-outline" type="button" onClick={() => void profile.refetch()}>Try again</button>}
            />
          ) : (
            <ProfileForm key={profile.data.user_id} user={user} displayName={profile.data.display_name} />
          )}

          <AccountAccessCard
            user={user}
            showAccountId={profile.isSuccess}
            copyMessage={copyMessage}
            onCopy={async () => {
              try {
                await navigator.clipboard.writeText(user.id)
                setCopyMessage('Account ID copied.')
              } catch {
                setCopyMessage('Select the account ID to copy it.')
              }
            }}
            signingOut={signOut.isPending}
            signOutError={signOut.isError}
            onSignOut={() => signOut.mutate()}
          />
        </>
      )}

      {tab === 'appearance' && <AppearancePanel />}

      {tab === 'notifications' && (
        <section className="st-panel">
          <div className="st-panel-head">
            <h3>Notifications &amp; preferences</h3>
            <Link className="button button-outline" to="/attendee/notifications">
              View alerts <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="st-panel-body">
            <p style={{ color: 'var(--st-muted)' }}>
              Seat offers and cancellations are always enabled.
            </p>
            {profile.isSuccess && <UpdatePreference userId={user.id} />}
            <div className="st-hint">
              <Info size={16} aria-hidden="true" />
              <span>Mark alerts as read in your notifications feed. Security emails stay enabled.</span>
            </div>
          </div>
        </section>
      )}

      {tab === 'account' && (
        <>
          <AccountAccessCard
            user={user}
            showAccountId={profile.isSuccess}
            copyMessage={copyMessage}
            onCopy={async () => {
              try {
                await navigator.clipboard.writeText(user.id)
                setCopyMessage('Account ID copied.')
              } catch {
                setCopyMessage('Select the account ID to copy it.')
              }
            }}
            signingOut={signOut.isPending}
            signOutError={signOut.isError}
            onSignOut={() => signOut.mutate()}
          />
          <ActiveSessionsPanel userId={user.id} />
        </>
      )}
    </div>
  )
}

function describeSession(userAgent?: string) {
  if (!userAgent) return 'Browser session'
  const browser = /Edg\//i.test(userAgent) ? 'Edge'
    : /Chrome\//i.test(userAgent) ? 'Chrome'
      : /Firefox\//i.test(userAgent) ? 'Firefox'
        : /Safari\//i.test(userAgent) ? 'Safari'
          : 'Browser'
  const os = /iPhone|iPad/i.test(userAgent) ? 'iOS'
    : /Android/i.test(userAgent) ? 'Android'
      : /Mac OS X|Macintosh/i.test(userAgent) ? 'macOS'
        : /Windows/i.test(userAgent) ? 'Windows'
          : /Linux/i.test(userAgent) ? 'Linux'
            : ''
  return os ? `${browser} on ${os}` : `${browser} session`
}

function formatSessionTime(iso: string) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? 'Unknown'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function ActiveSessionsPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [confirmOthers, setConfirmOthers] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const sessionsKey = ['private', userId, 'sessions'] as const

  const sessions = useQuery({
    queryKey: sessionsKey,
    queryFn: async () => {
      const auth = requireBackend().auth
      const [currentRaw, listed] = await Promise.all([
        auth.$fetch('/get-session').catch(() => null) as Promise<{ session?: { id?: string } } | null>,
        auth.listSessions(),
      ])
      if (listed.error) throw listed.error
      const currentId = currentRaw?.session?.id ?? null
      const items = [...listed.data.sessions].sort((a, b) => {
        if (a.id === currentId) return -1
        if (b.id === currentId) return 1
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      })
      return { currentId, items }
    },
  })

  const revokeOne = useMutation({
    mutationFn: async (token: string) => {
      const { error } = await requireBackend().auth.revokeSession({ token })
      if (error) throw error
    },
    onSuccess: async () => {
      setConfirmId(null)
      setStatusMessage('Session revoked.')
      await queryClient.invalidateQueries({ queryKey: sessionsKey })
    },
  })

  const revokeOthers = useMutation({
    mutationFn: async () => {
      const { error } = await requireBackend().auth.revokeOtherSessions()
      if (error) throw error
    },
    onSuccess: async () => {
      setConfirmOthers(false)
      setStatusMessage('Signed out other devices.')
      await queryClient.invalidateQueries({ queryKey: sessionsKey })
    },
  })

  const items = sessions.data?.items ?? []
  const currentId = sessions.data?.currentId ?? null
  const hasOtherSessions = items.some((item) => item.id !== currentId)

  return (
    <section className="st-panel" aria-labelledby="active-sessions-title">
      <div className="st-panel-head">
        <h3 id="active-sessions-title">Active sessions</h3>
        {hasOtherSessions && !confirmOthers && (
          <button
            type="button"
            className="button button-outline"
            disabled={revokeOthers.isPending || revokeOne.isPending}
            onClick={() => { setConfirmOthers(true); setStatusMessage('') }}
          >
            Sign out other devices
          </button>
        )}
      </div>

      {confirmOthers && (
        <div className="st-panel-body" style={{ borderBottom: '1px solid var(--st-line)' }}>
          <p style={{ marginBottom: 12 }}>Sign out all other devices? This browser will stay signed in.</p>
          <div className="account-actions">
            <button type="button" className="button button-danger" disabled={revokeOthers.isPending} onClick={() => revokeOthers.mutate()}>
              {revokeOthers.isPending ? 'Signing out…' : 'Confirm sign out others'}
            </button>
            <button type="button" className="button button-outline" disabled={revokeOthers.isPending} onClick={() => setConfirmOthers(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {sessions.isPending ? (
        <div className="st-panel-body"><p role="status">Loading active sessions…</p></div>
      ) : sessions.isError ? (
        <div className="st-panel-body">
          <p role="alert" className="field-error" style={{ marginBottom: 12 }}>Couldn’t load active sessions.</p>
          <button type="button" className="button button-outline" onClick={() => void sessions.refetch()}>Try again</button>
        </div>
      ) : (
        <>
          {items.map((item) => {
            const isCurrent = item.id === currentId
            const confirming = confirmId === item.id
            return (
              <div className="st-entry" key={item.id}>
                <div className="st-entry-main">
                  <span className="st-avatar tint1" aria-hidden="true"><Monitor size={18} /></span>
                  <div>
                    <h3>{describeSession(item.userAgent)}</h3>
                    <small>
                      Last active {formatSessionTime(item.updatedAt)}
                      {item.ipAddress ? ` · ${item.ipAddress}` : ''}
                    </small>
                  </div>
                </div>
                {isCurrent ? (
                  <span className="st-tag is-purple">This device</span>
                ) : confirming ? (
                  <div className="account-actions">
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={revokeOne.isPending}
                      onClick={() => revokeOne.mutate(item.token)}
                    >
                      {revokeOne.isPending ? 'Revoking…' : 'Confirm revoke'}
                    </button>
                    <button
                      type="button"
                      className="button button-outline"
                      disabled={revokeOne.isPending}
                      onClick={() => setConfirmId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="button button-outline"
                    disabled={revokeOne.isPending || revokeOthers.isPending}
                    onClick={() => { setConfirmId(item.id); setStatusMessage('') }}
                  >
                    Revoke
                  </button>
                )}
              </div>
            )
          })}
          {(revokeOne.isError || revokeOthers.isError) && (
            <div className="st-panel-body" style={{ paddingTop: 0 }}>
              <p role="alert" className="field-error">Couldn’t revoke that session. Try again.</p>
            </div>
          )}
          {statusMessage && (
            <div className="st-panel-body" style={{ paddingTop: 0 }}>
              <p role="status" className="green-text">{statusMessage}</p>
            </div>
          )}
        </>
      )}

      <div className="st-panel-body" style={{ paddingTop: 10 }}>
        <div className="st-hint">
          <Info size={16} aria-hidden="true" />
          <span>Session tokens are never displayed here. Use Forgot password on the sign-in screen to request a reset link.</span>
        </div>
      </div>
    </section>
  )
}

function AccountAccessCard({
  user,
  showAccountId,
  copyMessage,
  onCopy,
  signingOut,
  signOutError,
  onSignOut,
}: {
  user: AccountUser
  showAccountId: boolean
  copyMessage: string
  onCopy: () => Promise<void>
  signingOut: boolean
  signOutError: boolean
  onSignOut: () => void
}) {
  return (
    <section className="st-panel">
      <div className="st-panel-head">
        <h3>Account access</h3>
      </div>
      {user.email && (
        <div className="st-entry">
          <div className="st-entry-main">
            <span className="st-avatar" aria-hidden="true"><Mail size={18} /></span>
            <div>
              <h3>Sign-in email</h3>
              <p>{user.email}</p>
            </div>
          </div>
          <span className="st-tag is-green"><CheckCircle2 size={13} aria-hidden="true" /> Verified account</span>
        </div>
      )}
      <div className="st-panel-body" style={{ borderTop: user.email ? '1px solid var(--st-line)' : 0 }}>
        {showAccountId && (
          <div style={{ marginBottom: 18 }}>
            <label className="account-id-label" htmlFor="account-id">Account ID</label>
            <div className="account-id field" style={{ marginTop: 6 }}>
              <input id="account-id" value={user.id} readOnly />
              <button type="button" className="button button-outline" onClick={() => void onCopy()}>
                <Copy size={16} aria-hidden="true" /> Copy
              </button>
            </div>
            <p className="form-hint">Share this ID with an organization owner to join their team.</p>
            {copyMessage && <p role="status" className="green-text" style={{ marginTop: 6 }}>{copyMessage}</p>}
          </div>
        )}
        <div className="account-actions">
          <Link to="/organizer/settings" className="button button-outline">
            Organizations <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <button type="button" className="button button-outline" disabled={signingOut} onClick={onSignOut}>
            <LogOut size={16} aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
        {signOutError && <p role="alert" className="field-error" style={{ marginTop: 10 }}>Couldn’t sign out. Try again.</p>}
      </div>
    </section>
  )
}

function ProfileForm({ user, displayName }: { user: AccountUser; displayName: string }) {
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState: { errors, isDirty }, reset } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { display_name: displayName },
  })
  const save = useMutation({
    mutationFn: async (values: z.infer<typeof profileSchema>) => {
      const { data, error } = await requireBackend().from('profiles').update(values)
        .eq('user_id', user.id).select('user_id, display_name').single()
      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.setQueryData(profileKey(user.id), data)
      reset({ display_name: data.display_name })
    },
  })

  return (
    <section className="st-panel">
      <form className="st-panel-body" onSubmit={handleSubmit((values) => save.mutate(values))} noValidate>
        <div className="st-identity">
          <span className="st-avatar is-lg tint1" aria-hidden="true">{initialsOf(displayName)}</span>
          <div>
            <h2>{displayName}</h2>
            <p>{user.email ?? 'SeatRelay member'}</p>
          </div>
        </div>
        <div className="st-fields">
          <div className="field">
            <label htmlFor="profile-name">Display name</label>
            <input
              id="profile-name"
              maxLength={80}
              {...register('display_name')}
              aria-invalid={Boolean(errors.display_name)}
              aria-describedby={errors.display_name ? 'profile-name-error' : undefined}
            />
            {errors.display_name && <p className="field-error" id="profile-name-error">{errors.display_name.message}</p>}
          </div>
        </div>
        <div className="st-hint">
          <Info size={16} aria-hidden="true" />
          <span>City and bio fields are not stored in the current profile schema. Only your display name is editable right now.</span>
        </div>
        {save.isSuccess && !isDirty && <p role="status" className="green-text" style={{ marginTop: 12 }}>Profile saved.</p>}
        {save.isError && <p role="alert" className="field-error" style={{ marginTop: 12 }}>Couldn’t save your profile. Try again.</p>}
        <div className="st-foot">
          <button
            type="button"
            className="button button-outline"
            disabled={!isDirty || save.isPending}
            onClick={() => reset({ display_name: displayName })}
          >
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={!isDirty || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>
    </section>
  )
}

function AppearancePanel() {
  const { preference, setThemePreference } = useThemePreference()
  const options: { value: ThemePreference; label: string; icon: typeof Sun; variant: string }[] = [
    { value: 'light', label: 'Light', icon: Sun, variant: '' },
    { value: 'dark', label: 'Dark', icon: Moon, variant: 'is-dark' },
    { value: 'system', label: 'System', icon: Monitor, variant: 'is-system' },
  ]

  return (
    <section className="st-panel">
      <div className="st-panel-head">
        <h3>Appearance</h3>
      </div>
      <div className="st-panel-body">
        <p style={{ color: 'var(--st-muted)', marginBottom: 18 }}>
          Choose a theme for SeatRelay. Your choice stays synced with the header toggle across all pages.
        </p>
        <div className="st-themes" role="group" aria-label="Theme preference">
          {options.map(({ value, label, icon: Icon, variant }) => {
            const active = preference === value
            return (
              <button
                key={value}
                type="button"
                className="st-theme-choice"
                aria-pressed={active}
                onClick={() => setThemePreference(value)}
              >
                <div className={`st-mini ${variant}`} aria-hidden="true">
                  <div className="st-mini-nav" />
                  <div className="st-mini-hero">
                    <img src="/badges.png" width={640} height={427} alt="" decoding="async" />
                  </div>
                  <div className="st-mini-rows" />
                </div>
                <span className="st-theme-choice-label">
                  <Icon size={16} aria-hidden="true" />
                  {label}
                  {active && <CheckCircle2 size={16} aria-hidden="true" />}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function UpdatePreference({userId}:{userId:string}){
  const cache=useQueryClient()
  const queryKey=['private',userId,'optional-updates']
  const current=useQuery({queryKey,queryFn:async()=>{
    const {data,error}=await requireBackend().from('profiles').select('event_updates').eq('user_id',userId).single()
    if(error) throw error
    return data.event_updates
  }})
  const save=useMutation({mutationFn:async(value:boolean)=>{
    const {data,error}=await requireBackend().from('profiles').update({event_updates:value}).eq('user_id',userId).select('event_updates').single()
    if(error) throw error
    return data.event_updates
  },onSuccess:value=>{cache.setQueryData(queryKey,value)}})
  if(current.isPending) return <p>Loading preferences…</p>
  if(current.isError) return <button onClick={()=>void current.refetch()}>Retry loading preferences</button>
  return <><label><input type="checkbox" checked={save.isPending ? save.variables : current.data} disabled={save.isPending} onChange={e=>save.mutate(e.target.checked)}/> Registration emails and 24-hour event reminders</label>
    {save.isError && <p role="alert">Could not save preference.</p>}
    {save.isSuccess && <p role="status">Preference saved.</p>}</>
}
