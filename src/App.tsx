import { lazy } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Today } from './screens/Today';

const Train = lazy(() => import('./screens/train/TrainPlan'));
const Runner = lazy(() => import('./screens/train/Runner'));
const ExerciseDetail = lazy(() => import('./screens/train/ExerciseDetail'));
const Programs = lazy(() => import('./screens/train/Programs'));
const Endurance = lazy(() => import('./screens/train/Endurance'));
const Fuel = lazy(() => import('./screens/fuel/Fuel'));
const ShakeLab = lazy(() => import('./screens/fuel/ShakeLab'));
const MealPlan = lazy(() => import('./screens/fuel/MealPlan'));
const Grocery = lazy(() => import('./screens/fuel/Grocery'));
const Supplements = lazy(() => import('./screens/fuel/Supplements'));
const Body = lazy(() => import('./screens/Body'));
const Recover = lazy(() => import('./screens/Recover'));
const Health = lazy(() => import('./screens/Health'));
const Plan = lazy(() => import('./screens/Plan'));
const Insights = lazy(() => import('./screens/Insights'));
const Settings = lazy(() => import('./screens/Settings'));
const More = lazy(() => import('./screens/More'));

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Today /> },
      { path: 'train', element: <Train /> },
      { path: 'train/run/:id', element: <Runner /> },
      { path: 'train/exercise/:id', element: <ExerciseDetail /> },
      { path: 'train/programs', element: <Programs /> },
      { path: 'train/endurance', element: <Endurance /> },
      { path: 'fuel', element: <Fuel /> },
      { path: 'fuel/shakes', element: <ShakeLab /> },
      { path: 'fuel/plan', element: <MealPlan /> },
      { path: 'fuel/grocery', element: <Grocery /> },
      { path: 'supplements', element: <Supplements /> },
      { path: 'body', element: <Body /> },
      { path: 'recover', element: <Recover /> },
      { path: 'health', element: <Health /> },
      { path: 'plan', element: <Plan /> },
      { path: 'insights', element: <Insights /> },
      { path: 'settings', element: <Settings /> },
      { path: 'more', element: <More /> },
      { path: '*', element: <Today /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
