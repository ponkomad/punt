'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useLayoutEffect } from 'react'
import { useCurrentUser } from '@/hooks/use-current-user'
import { apiFetch } from '@/lib/base-path'
import { isDemoMode } from '@/lib/demo'

type Theme = 'dark' | 'light'
const ThemeContext = createContext({
  theme: 'dark' as Theme,
  canChange: false,
  error: false,
  setTheme: (_theme: Theme) => {},
})

export function useWorkspaceTheme() {
  return useContext(ThemeContext)
}

export function WorkspaceThemeProvider({ children }: { children: ReactNode }) {
  const userId = useCurrentUser()?.id
  const queryClient = useQueryClient()
  const demoKey = `punt-demo-theme:${userId}`
  const queryKey = ['workspace-theme', userId]
  const query = useQuery({
    queryKey,
    enabled: !!userId,
    queryFn: async ({ signal }): Promise<Theme> => {
      if (isDemoMode()) return localStorage.getItem(demoKey) === 'light' ? 'light' : 'dark'
      const response = await apiFetch('/api/me', { signal })
      if (!response.ok) throw new Error('Could not load theme')
      return (await response.json()).lightTheme ? 'light' : 'dark'
    },
  })

  const save = useMutation({
    onMutate: (choice) =>
      queryClient.cancelQueries({ queryKey: ['workspace-theme', choice.userId] }),
    mutationFn: async (choice: { userId: string; theme: Theme }) => {
      if (isDemoMode()) {
        localStorage.setItem(`punt-demo-theme:${choice.userId}`, choice.theme)
      } else {
        const response = await apiFetch('/api/me', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lightTheme: choice.theme === 'light' }),
        })
        if (!response.ok) throw new Error('Could not save theme')
      }
    },
    onSuccess: (_, choice) => {
      queryClient.setQueryData(['workspace-theme', choice.userId], choice.theme)
    },
  })

  const pendingChoice = save.isPending && save.variables?.userId === userId ? save.variables : null
  const theme = pendingChoice?.theme ?? query.data ?? 'dark'
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  return (
    <ThemeContext.Provider
      value={{
        theme,
        canChange: !!userId && !query.isLoading && !save.isPending,
        error: query.isError || (save.isError && save.variables?.userId === userId),
        setTheme: (next) => {
          if (userId) save.mutate({ userId, theme: next })
        },
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}
