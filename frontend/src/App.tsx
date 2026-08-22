import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { InputPage } from './pages/InputPage';
import { HoleListPage } from './pages/HoleListPage';
import { HoleDetailPage } from './pages/HoleDetailPage';
import { DocumentPage } from './pages/DocumentPage';
import { MapPage } from './pages/MapPage';
import { DashboardPage } from './pages/DashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<InputPage />} />
          <Route path="/requests/:id/holes" element={<HoleListPage />} />
          <Route path="/holes/:id" element={<HoleDetailPage />} />
          <Route path="/requests/:id/document" element={<DocumentPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
