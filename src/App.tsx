// app.tsx
import {
  BrowserRouter, Routes, Route,
} from 'react-router-dom';

// useSyncOnReconnect() // <- desativado por enquanto; sync agora é manual via SyncButton

// components
import { AutenticatedRoute } from "./components/AutenticatedRoute.tsx";
import { RouteAccessGuard } from "./components/RouteAccessGuard.tsx";
import { LogoutRoute } from "./components/LogoutButton.tsx";
import Layout from './components/Layout.tsx';

// pages
import Home from "./pages/Home.tsx"
import Login from './pages/Login.tsx';
import NotFound from './pages/NotFound.tsx';
import AdminPage from './pages/modules/Admin.tsx';
import ConfigPage from './pages/modules/ConfigPage.tsx';

// modules
import ConferenciaPage from './pages/modules/Conferencia.tsx';
import CadastrosPage from './pages/modules/Cadastros.tsx';
import AnalisesPage from './pages/modules/Analises.tsx';
import { Toaster } from './components/Toaster'
import { Rodape } from './components/Rodape'
// ...
<Toaster />

function App() {
  return (
    <BrowserRouter>
      {/* o conteúdo ocupa no mínimo a altura da tela: o rodapé fica sempre depois dela */}
      <div className="min-h-screen">
      <Routes>

        <Route path='/login' element={<Login />} />
        <Route path='/logout' element={<LogoutRoute />} />

        <Route element={<AutenticatedRoute />}>

          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/config" element={<ConfigPage />} />
          </Route>

          <Route element={<RouteAccessGuard />}>
            <Route path='/conferencia' element={<ConferenciaPage />} />
            <Route path='/cadastros' element={<CadastrosPage />} />
            <Route path='/analises' element={<AnalisesPage />} />
          </Route>

        </Route>

        <Route path='/*' element={<NotFound />} />
      </Routes>
      </div>
      <Rodape />
    </BrowserRouter>
  )
}

export default App