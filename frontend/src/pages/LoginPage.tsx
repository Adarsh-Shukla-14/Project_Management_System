import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, Layers, GraduationCap } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.tsx'
import { Button, Field, inputClass } from '../components/ui.tsx'
import { ApiError } from '../services/api.ts'

export function LoginPage() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const allowPublicRegistration = import.meta.env.VITE_ENABLE_PUBLIC_REGISTRATION === 'true'
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else if (allowPublicRegistration) {
        await register({
          email,
          password,
          fullName,
          ...(jobTitle ? { jobTitle } : {}),
        })
      }
      navigate('/')
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to authenticate. Please check backend connectivity.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 lg:flex-row">
      {/* Left Brand Panel */}
      <div className="flex flex-1 flex-col justify-between p-8 text-white lg:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold">
            O
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">OpsForge</p>
            <p className="text-xs text-slate-400">
              Multi-Project Management & Engineering Operations
            </p>
          </div>
        </div>

        <div className="my-12 max-w-lg">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Run engineering delivery, workload, evidence, and growth from one workspace.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Modular monolith platform backed by Express 5, Prisma 7, and PostgreSQL 16 —
            built for transparent task tracking, project-scoped security, and a dedicated
            personal backend learning roadmap.
          </p>
          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3">
              <Layers className="mt-0.5 h-5 w-5 text-indigo-400" />
              <div>
                <p className="text-sm font-semibold">Projects, Modules & Dependencies</p>
                <p className="text-xs text-slate-400">
                  Track delivery progress, cycle-checked dependencies, blockers, and reviews.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold">RBAC & Transparent Evidence</p>
                <p className="text-xs text-slate-400">
                  Opaque DB sessions, project-level access control, and safe local file uploads.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <GraduationCap className="mt-0.5 h-5 w-5 text-amber-400" />
              <div>
                <p className="text-sm font-semibold">Personal Backend Learning Track</p>
                <p className="text-xs text-slate-400">
                  Strictly private roadmap, notes, and hours separated from work performance.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Secure workspace · PostgreSQL 16 · No covert surveillance
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 lg:p-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to workspace' : 'Create developer account'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'login'
                ? 'Enter your credentials to continue.'
                : 'New accounts start with the Developer role.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && allowPublicRegistration && (
              <>
                <Field label="Full name">
                  <input
                    className={inputClass}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    required
                  />
                </Field>
                <Field label="Job title (optional)">
                  <input
                    className={inputClass}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Backend Developer"
                  />
                </Field>
              </>
            )}

            <Field label="Email address">
              <input
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@platform.local"
                required
              />
            </Field>

            <Field label="Password">
              <input
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Enter password' : 'Minimum 8 characters'}
                required
              />
            </Field>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <Button type="submit" disabled={submitting} className="w-full py-2.5">
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
            </Button>
          </form>

          {allowPublicRegistration && (
          <div className="mt-5 text-center text-xs text-slate-500">
            {mode === 'login' ? (
              <>
                Need an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register')
                    setError(null)
                  }}
                  className="cursor-pointer font-semibold text-indigo-600 hover:underline"
                >
                  Register
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError(null)
                  }}
                  className="cursor-pointer font-semibold text-indigo-600 hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
          )}


        </div>
      </div>
    </div>
  )
}
