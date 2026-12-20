import { render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES } from '@/locale/messages'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect } from 'vitest'

import { hookUseTheme } from '@/hooks/useTheme'

import { HomePage } from '~/pages/HomePage'
import { RestaurantPage } from '~/pages/RestaurantPage'
import { CartPage } from '~/pages/CartPage'
import { OrderHistoryPage } from '~/pages/OrderHistoryPage'
import { OrderTrackingPage } from '~/pages/OrderTrackingPage'
import { ProfilePage } from '~/pages/ProfilePage'

/** アプリと同じ React Router の future フラグ（警告を出さず、本番と同じ挙動で描く） */
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

const TestProviders = ({
  children,
  initialEntries = ['/'],
}: {
  children: React.ReactNode
  initialEntries?: string[]
}) => {
  const { theme } = hookUseTheme()
  return (
    // アプリ（App.tsx）と同じく、DS の文言は英語で出す
    <DsLocaleProvider locale='en'>
      <ThemeProvider theme={theme}>
        <MemoryRouter future={ROUTER_FUTURE} initialEntries={initialEntries}>
          {children}
        </MemoryRouter>
      </ThemeProvider>
    </DsLocaleProvider>
  )
}

const renderPage = (page: React.ReactNode, path = '/', route = '/') => {
  return render(
    <TestProviders initialEntries={[path]}>
      <Routes>
        <Route path={route} element={page} />
      </Routes>
    </TestProviders>
  )
}

describe('KazeEats Pages - Smoke Tests', () => {
  it('renders HomePage without crashing', () => {
    renderPage(<HomePage />)
    expect(screen.getByText('What would you like to eat?')).toBeTruthy()
  })

  it('renders RestaurantPage for existing restaurant', () => {
    renderPage(<RestaurantPage />, '/restaurant/r1', '/restaurant/:id')
    expect(screen.getByText('Sakura Sushi')).toBeTruthy()
  })

  it('renders RestaurantPage 404 for missing restaurant', () => {
    renderPage(<RestaurantPage />, '/restaurant/nonexistent', '/restaurant/:id')
    expect(screen.getByText(EN_MESSAGES.notFound.title)).toBeTruthy()
  })

  it('renders CartPage without crashing', () => {
    renderPage(<CartPage />)
    expect(screen.getByText('Your cart is empty')).toBeTruthy()
  })

  it('renders OrderHistoryPage without crashing', () => {
    renderPage(<OrderHistoryPage />)
    expect(screen.getByText('Orders')).toBeTruthy()
  })

  it('renders OrderTrackingPage for existing order', () => {
    renderPage(<OrderTrackingPage />, '/orders/o1', '/orders/:id')
    expect(screen.getByText(/Order #O1/)).toBeTruthy()
  })

  it('renders OrderTrackingPage 404 for missing order', () => {
    renderPage(<OrderTrackingPage />, '/orders/nonexistent', '/orders/:id')
    expect(screen.getByText(EN_MESSAGES.notFound.title)).toBeTruthy()
  })

  it('renders ProfilePage without crashing', () => {
    renderPage(<ProfilePage />)
    expect(screen.getByText('Account')).toBeTruthy()
  })
})
