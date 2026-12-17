import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { NotFoundPage } from './pages/NotFoundPage';

// Each page is its own chunk, loaded when its route is first opened, so the
// charting library (used by the runs and test history pages) is not part of
// the first download for the other pages. Layout shows a fallback meanwhile.
const RunsPage = lazy(() => import('./pages/RunsPage').then((m) => ({ default: m.RunsPage })));
const UploadPage = lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })));
const RunDetailPage = lazy(() => import('./pages/RunDetailPage').then((m) => ({ default: m.RunDetailPage })));
const TestsPage = lazy(() => import('./pages/TestsPage').then((m) => ({ default: m.TestsPage })));
const TestHistoryPage = lazy(() => import('./pages/TestHistoryPage').then((m) => ({ default: m.TestHistoryPage })));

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
