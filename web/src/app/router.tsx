import { Navigate, createBrowserRouter } from "react-router";

import { RootLayout } from "./layouts/root-layout";
import { HomeRoute } from "./routes/home";

/**
 * The home page ships with the main bundle; every other page is lazy-loaded per route.
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <HomeRoute /> },
      {
        path: "example",
        lazy: () => import("./routes/example").then((m) => ({ Component: m.ExampleRoute })),
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
