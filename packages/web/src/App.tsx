import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { NotFoundPage } from './pages/NotFoundPage';
import { RunDetailPage } from './pages/RunDetailPage';
import { RunsPage } from './pages/RunsPage';
import { TestHistoryPage } from './pages/TestHistoryPage';
import { TestsPage } from './pages/TestsPage';
import { UploadPage } from './pages/UploadPage';

/** Routes from docs/ai/spec.md section 5. Rendered inside a router (see main.tsx). */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<RunsPage />} />
        <Route path="upload" element={<UploadPage />} />
        <Route path="runs/:runId" element={<RunDetailPage />} />
        <Route path="runs/:runId/tests" element={<TestsPage />} />
        <Route path="tests/history" element={<TestHistoryPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
