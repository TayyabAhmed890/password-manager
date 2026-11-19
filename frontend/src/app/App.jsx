import { BrowserRouter, Route, Routes } from 'react-router-dom'
import HomePage from '../features/landing/pages/HomePage'
import LoginPage from '../features/auth/pages/LoginPage'
import RegisterPage from '../features/auth/pages/RegisterPage'
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage'
import CreatePasswordPage from '../features/vault/pages/CreatePasswordPage'
import PasswordPage from '../features/vault/pages/PasswordPage'
import VaultLayout from '../features/vault/components/VaultLayout'
import { VaultProvider } from '../features/vault/components/VaultProvider'
import VaultToastProvider from '../features/vault/components/VaultToastContext.jsx'
import { AuthProvider } from './AuthContext.jsx'
import { GuestOnly, RequireAuth } from './RouteGuards'
import NotFoundPage from './NotFoundPage'
import { useAuth } from './useAuth'

const AuthenticatedVault = () => {
  const { user } = useAuth()
  return (
    <VaultProvider key={user.id}>
      <VaultLayout />
    </VaultProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <VaultToastProvider>
          <Routes>
            <Route path="/" element={<GuestOnly><HomePage /></GuestOnly>} />
            <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
            <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route element={<RequireAuth><AuthenticatedVault /></RequireAuth>}>
              <Route path="/passwords" element={<PasswordPage />} />
              <Route path="/passwords/create" element={<CreatePasswordPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </VaultToastProvider>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
