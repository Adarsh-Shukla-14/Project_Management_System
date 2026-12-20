import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { apiRequest } from '../services/api.ts'
import type { ApiEnvelope, UserSummary } from '../types/api.ts'

interface AuthContextValue {
  user: UserSummary | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (payload: {
    email: string
    password: string
    fullName: string
    jobTitle?: string
  }) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  hasPermission: (key: string) => boolean
  hasRole: (role: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const response = await apiRequest<ApiEnvelope<{ user: UserSummary }>>('/api/auth/me')
      setUser(response.data.user)
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshUser()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshUser])

  const login = useCallback(async (email: string, password: string) => {
    const response = await apiRequest<ApiEnvelope<{ user: UserSummary }>>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    setUser(response.data.user)
  }, [])

  const register = useCallback(
    async (payload: {
      email: string
      password: string
      fullName: string
      jobTitle?: string
    }) => {
      const response = await apiRequest<ApiEnvelope<{ user: UserSummary }>>(
        '/api/auth/register',
        { method: 'POST', body: payload },
      )
      setUser(response.data.user)
    },
    [],
  )

  const logout = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    setUser(null)
  }, [])

  const hasPermission = useCallback(
    (key: string) => {
      if (!user) return false
      return user.roles.includes('ADMIN') || Boolean(user.permissions?.includes(key))
    },
    [user],
  )

  const hasRole = useCallback(
    (role: string) => Boolean(user?.roles.includes(role)),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      login,
      register,
      logout,
      refreshUser,
      hasPermission,
      hasRole,
    }),
    [user, isLoading, login, register, logout, refreshUser, hasPermission, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
